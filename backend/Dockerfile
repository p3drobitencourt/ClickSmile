FROM eclipse-temurin:21-jdk-jammy AS builder
WORKDIR /app

# Copy gradle wrapper
COPY gradlew .
COPY gradle gradle
RUN chmod +x gradlew

# Copy build files
COPY build.gradle settings.gradle ./

# Copy source code
COPY src src

# Build the application
RUN ./gradlew bootJar -x test

# Move the correct jar to a known location
RUN find build/libs -name "*.jar" -not -name "*plain*" -exec cp {} /app/app.jar \;

FROM eclipse-temurin:21-jre-jammy
WORKDIR /app
COPY --from=builder /app/app.jar .

# Configuração Railway / Render
EXPOSE 8080 10000

# Instância pequena (512 MB, fração de CPU): o ZGC e a compilação completa deixavam a inicialização
# acima de 3 minutos, e o Render desistia da versão nova e voltava para a anterior.
ENTRYPOINT ["java", "-XX:MaxRAMPercentage=75.0", "-XX:+UseSerialGC", "-XX:TieredStopAtLevel=1", "-jar", "app.jar"]
