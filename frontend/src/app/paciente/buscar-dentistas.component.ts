import { CommonModule } from '@angular/common';
import { AfterViewInit, Component, DestroyRef, HostListener, NgZone, OnDestroy, OnInit, effect, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { finalize } from 'rxjs/operators';
import * as L from 'leaflet';
import 'leaflet.heat';
import { AuthService } from '../auth/auth.service';
import { AgendamentoService } from '../services/agendamento';
import { ChatService } from '../services/chat.service';
import { DentistDirectoryService, DentistSummary, ScheduleSlot } from '../services/dentist-directory.service';
import { SkeletonCardComponent } from '../shared/components/skeleton-card.component';
import { dataLocal } from '../shared/data';
import { ToastService } from '../shared/toast.service';

interface DaySchedule {
  dateString: string;
  weekday: string;
  dayAndMonth: string;
  slots: ScheduleSlot[];
}

/** Valor do controle deslizante que significa "sem limite de distância". */
const DISTANCIA_LIVRE = 100;
const SAO_PAULO: L.LatLngTuple = [-23.5505, -46.6333];

@Component({
  selector: 'app-buscar-dentistas',
  standalone: true,
  imports: [CommonModule, FormsModule, SkeletonCardComponent],
  templateUrl: './buscar-dentistas.component.html',
  styleUrl: './buscar-dentistas.component.scss',
})
export class BuscarDentistasComponent implements OnInit, AfterViewInit, OnDestroy {
  readonly DISTANCIA_LIVRE = DISTANCIA_LIVRE;

  dentists: DentistSummary[] = [];
  filteredDentists: DentistSummary[] = [];
  especialidades: string[] = [];
  selectedDentist: DentistSummary | null = null;
  groupedSchedule: DaySchedule[] = [];

  isLoadingDentists = false;
  isLoadingSlots = false;
  hasError = false;
  abrindoChat = false;
  reservingSlotIso: string | null = null;
  slotEscolhido: string | null = null;

  locationState: 'PENDING' | 'GRANTED' | 'DENIED' | 'PROMPTING' = 'PROMPTING';
  filters = { nome: '', especialidade: '', distanciaMax: DISTANCIA_LIVRE };
  sortOption: 'nearest' | 'name' = 'nearest';

  hoveredDentistaId = signal<string | null>(null);

  private readonly meuId: string;
  private readonly minhaClinica: string | null;
  private userLocation?: { lat: number; lng: number };
  private map?: L.Map;
  private heatLayer?: L.Layer;
  private userMarker?: L.Marker;
  private markerMap = new Map<string, L.Marker>();
  private destroyRef = inject(DestroyRef);

  private readonly defaultIcon = L.icon({
    iconUrl: 'leaflet/marker-icon.png',
    iconRetinaUrl: 'leaflet/marker-icon-2x.png',
    shadowUrl: 'leaflet/marker-shadow.png',
    iconSize: [25, 41],
    iconAnchor: [12, 41],
    shadowSize: [41, 41]
  });

  private readonly activeIcon = L.divIcon({
    className: 'custom-active-marker',
    html: '<div class="w-8 h-8 bg-cs-primary rounded-full border-2 border-white shadow-lg animate-bounce"></div>',
    iconSize: [32, 32],
    iconAnchor: [16, 32]
  });

  constructor(
    auth: AuthService,
    private agendamentoService: AgendamentoService,
    private dentistDirectory: DentistDirectoryService,
    private chatService: ChatService,
    private toast: ToastService,
    private zone: NgZone,
    private router: Router
  ) {
    this.meuId = auth.getSubject() ?? '';
    this.minhaClinica = auth.getTenantId();
    effect(() => {
      const activeId = this.hoveredDentistaId();
      this.markerMap.forEach((marker, id) => {
        marker.setIcon(id === activeId ? this.activeIcon : this.defaultIcon);
        marker.setZIndexOffset(id === activeId ? 1000 : 0);
      });
    });
  }

  ngOnInit(): void {
    this.loadDentists();
  }

  ngAfterViewInit(): void {
    // Eventos do mapa são constantes; fora da zona não disparam verificação da tela inteira.
    this.zone.runOutsideAngular(() => {
      this.map = L.map('dentist-map').setView(SAO_PAULO, 11);
      L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
        maxZoom: 19,
        attribution: '© <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
      }).addTo(this.map);
    });
    this.updateMapMarkers();
  }

  ngOnDestroy(): void {
    this.map?.remove();
  }

  loadDentists(): void {
    this.isLoadingDentists = true;
    this.hasError = false;
    this.dentistDirectory.listDentists()
      .pipe(takeUntilDestroyed(this.destroyRef), finalize(() => (this.isLoadingDentists = false)))
      .subscribe({
        next: (dentists) => {
          this.dentists = dentists ?? [];
          this.especialidades = [...new Set(this.dentists.map((d) => d.especialidade).filter(Boolean))].sort((a, b) => a.localeCompare(b));
          this.calcularDistancias();
        },
        error: () => (this.hasError = true),
      });
  }

  requestLocation(): void {
    if (!navigator.geolocation) {
      this.locationState = 'DENIED';
      return;
    }
    this.locationState = 'PENDING';
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        this.userLocation = { lat: pos.coords.latitude, lng: pos.coords.longitude };
        this.locationState = 'GRANTED';
        this.calcularDistancias();
      },
      () => (this.locationState = 'DENIED'),
      { timeout: 10000, maximumAge: 300000 }
    );
  }

  applyFilters(): void {
    const nome = this.semAcento(this.filters.nome);
    this.filteredDentists = this.dentists
      .filter((d) => !nome || this.semAcento(d.nome).includes(nome))
      .filter((d) => !this.filters.especialidade || d.especialidade === this.filters.especialidade)
      .filter((d) => this.filters.distanciaMax >= DISTANCIA_LIVRE || d.distanciaKm == null || d.distanciaKm <= this.filters.distanciaMax)
      .sort((a, b) =>
        // Só é possível agendar na própria clínica, então ela vem primeiro.
        Number(this.daMinhaClinica(b)) - Number(this.daMinhaClinica(a)) ||
        (this.sortOption === 'nearest' ? (a.distanciaKm ?? Infinity) - (b.distanciaKm ?? Infinity) || 0 : 0) ||
        a.nome.localeCompare(b.nome));
    this.updateMapMarkers();
  }

  limparFiltros(): void {
    this.filters = { nome: '', especialidade: '', distanciaMax: DISTANCIA_LIVRE };
    this.applyFilters();
  }

  daMinhaClinica(dentist: DentistSummary): boolean {
    return dentist.tenantId === this.minhaClinica;
  }

  selectDentist(dentist: DentistSummary): void {
    this.selectedDentist = dentist;
    this.slotEscolhido = null;
    this.groupedSchedule = this.agruparPorDia(dentist.slots ?? []);
    if (this.daMinhaClinica(dentist)) {
      this.loadSlots(dentist);
    }
  }

  @HostListener('document:keydown.escape')
  fecharDetalhes(): void {
    this.selectedDentist = null;
  }

  iniciarChat(dentist: DentistSummary): void {
    if (this.abrindoChat) return;
    this.abrindoChat = true;
    this.chatService.solicitarChat(this.meuId, dentist.id)
      .pipe(takeUntilDestroyed(this.destroyRef), finalize(() => (this.abrindoChat = false)))
      .subscribe({
        next: (sala) => void this.router.navigate(['/paciente/chat'], { queryParams: { sala: sala.id } }),
        error: () => undefined, // o interceptor já avisou
      });
  }

  bookSlot(): void {
    const dentist = this.selectedDentist;
    const inicio = this.slotEscolhido;
    if (!dentist || !inicio || this.reservingSlotIso) return;

    this.reservingSlotIso = inicio;
    this.agendamentoService.criar({ clienteId: this.meuId, dentistaId: dentist.id, dataHora: inicio })
      .pipe(takeUntilDestroyed(this.destroyRef), finalize(() => (this.reservingSlotIso = null)))
      .subscribe({
        next: () => {
          const quando = new Date(inicio).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' });
          this.toast.show(`Consulta com Dr(a). ${dentist.nome} em ${quando}.`, 'Consulta agendada', 'success');
          void this.router.navigateByUrl('/paciente/consultas');
        },
        error: () => {
          // Provavelmente outra pessoa reservou: mostra os horários que restaram.
          this.slotEscolhido = null;
          this.loadSlots(dentist);
        },
      });
  }

  initials(name: string): string {
    return (name || '').split(' ').filter(Boolean).slice(0, 2).map((p) => p[0].toUpperCase()).join('');
  }

  private loadSlots(dentist: DentistSummary): void {
    this.isLoadingSlots = true;
    this.dentistDirectory.getSlots(dentist.id)
      .pipe(takeUntilDestroyed(this.destroyRef), finalize(() => (this.isLoadingSlots = false)))
      .subscribe((slots) => {
        if (this.selectedDentist?.id === dentist.id) {
          this.groupedSchedule = this.agruparPorDia(slots);
        }
      });
  }

  private agruparPorDia(slots: ScheduleSlot[]): DaySchedule[] {
    const dias = new Map<string, DaySchedule>();
    [...slots].sort((a, b) => new Date(a.start).getTime() - new Date(b.start).getTime()).forEach((slot) => {
      const data = new Date(slot.start);
      const chave = dataLocal(data);
      if (!dias.has(chave)) {
        dias.set(chave, {
          dateString: chave,
          weekday: data.toLocaleDateString('pt-BR', { weekday: 'long' }),
          dayAndMonth: data.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' }),
          slots: []
        });
      }
      dias.get(chave)!.slots.push(slot);
    });
    return [...dias.values()];
  }

  private calcularDistancias(): void {
    const origem = this.userLocation;
    if (origem) {
      this.dentists.forEach((d) => {
        d.distanciaKm = d.latitude != null && d.longitude != null
          ? L.latLng(origem.lat, origem.lng).distanceTo([d.latitude, d.longitude]) / 1000
          : undefined;
      });
    }
    this.applyFilters();
  }

  private updateMapMarkers(): void {
    const map = this.map;
    if (!map) return;

    this.markerMap.forEach((m) => m.remove());
    this.markerMap.clear();
    this.heatLayer?.remove();
    this.userMarker?.remove();

    const pontos: L.LatLngTuple[] = [];
    this.filteredDentists.forEach((d) => {
      if (d.latitude == null || d.longitude == null) return;
      const rotulo = document.createElement('span');
      rotulo.textContent = `Dr(a). ${d.nome} · ${d.especialidade}`;
      const marker = L.marker([d.latitude, d.longitude], { icon: this.defaultIcon, alt: rotulo.textContent, keyboard: false })
        .addTo(map)
        .bindTooltip(rotulo)
        .on('click', () => this.zone.run(() => this.selectDentist(d)));
      this.markerMap.set(d.id, marker);
      pontos.push([d.latitude, d.longitude]);
    });

    // leaflet.heat se registra no L global, que não é o mesmo objeto do import de módulo.
    const heatLayer = (window as unknown as { L?: { heatLayer?: (p: L.LatLngTuple[], o: object) => L.Layer } }).L?.heatLayer;
    if (heatLayer && pontos.length > 0 && map.getSize().x > 0) {
      this.heatLayer = heatLayer(pontos, { radius: 40, blur: 25, maxZoom: 14 }).addTo(map);
    }

    if (this.userLocation) {
      const { lat, lng } = this.userLocation;
      this.userMarker = L.marker([lat, lng], {
        icon: L.divIcon({ className: 'custom-active-marker', html: '<div class="w-4 h-4 bg-cs-danger rounded-full border-2 border-white shadow-lg"></div>', iconSize: [16, 16] })
      }).addTo(map).bindTooltip('Você está aqui');
      pontos.push([lat, lng]);
    }

    if (pontos.length > 0) {
      map.fitBounds(L.latLngBounds(pontos), { padding: [50, 50], maxZoom: 14 });
    }
  }

  private semAcento(texto: string): string {
    return texto.normalize('NFD').replace(/\p{Diacritic}/gu, '').trim().toLowerCase();
  }
}
