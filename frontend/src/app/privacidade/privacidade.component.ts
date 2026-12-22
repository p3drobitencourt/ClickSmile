import { Location } from '@angular/common';
import { Component, inject } from '@angular/core';

/** Descreve o que o sistema realmente guarda e quem enxerga. Ao mudar o que é coletado, atualize aqui. */
@Component({
  selector: 'app-privacidade',
  standalone: true,
  template: `
    <main class="bg-cs-bg text-cs-text min-h-screen p-5 lg:p-10">
      <article class="max-w-2xl mx-auto leading-relaxed">
        <button type="button" (click)="voltar()" class="underline text-sm">Voltar</button>
        <h1 class="text-3xl font-bold mt-4 mb-2">Privacidade</h1>
        <p class="text-cs-muted mt-0">Como o ClickSmile usa os seus dados.</p>

        <h2 class="text-xl font-semibold mt-8 mb-2">O que guardamos</h2>
        <ul class="list-disc pl-5 space-y-1">
          <li>Cadastro: nome, e-mail, telefone e, se você informar, data de nascimento e documento.</li>
          <li>Consultas: dentista, data, horário e situação.</li>
          <li>Mensagens trocadas no chat com o dentista.</li>
          <li>Dentistas: CRO, especialidade e endereço de atendimento, usado para o mapa.</li>
        </ul>
        <p>A senha é guardada de forma embaralhada e ninguém consegue lê-la.</p>

        <h2 class="text-xl font-semibold mt-8 mb-2">Quem vê</h2>
        <p>A equipe da clínica em que você se cadastrou vê seu cadastro e suas consultas. As mensagens aparecem para você e para o dentista da conversa. Outras clínicas não têm acesso. Nome, especialidade, CRO, clínica, localização e horários dos dentistas são públicos, para que os pacientes possam encontrá-los.</p>

        <h2 class="text-xl font-semibold mt-8 mb-2">Localização e cookies</h2>
        <p>Sua localização só é usada se você permitir, para calcular a distância até os dentistas, e não é enviada para o nosso servidor. O mapa é carregado do OpenStreetMap. Usamos um cookie apenas para manter você conectado.</p>

        <h2 class="text-xl font-semibold mt-8 mb-2">WhatsApp e e-mail</h2>
        <p>Na conversa, seu telefone aparece para o dentista, e o telefone do dentista aparece para você, para quem preferir falar pelo WhatsApp. O que for dito lá segue as regras do WhatsApp e não fica no ClickSmile. Se você pedir uma nova senha, seu e-mail é usado pelo serviço que envia a mensagem.</p>

        <h2 class="text-xl font-semibold mt-8 mb-2">Seus direitos</h2>
        <p>Você pode pedir para ver, corrigir ou apagar seus dados. Fale com a clínica em que se cadastrou.</p>
      </article>
    </main>
  `,
})
export class PrivacidadeComponent {
  private location = inject(Location);

  voltar(): void {
    this.location.back();
  }
}
