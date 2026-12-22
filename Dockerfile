# Stage 1: Build
FROM eclipse-temurin:21-jdk-alpine AS builder
WORKDIR /app

# Copy gradle wrapper and config from backend folder
COPY backend/gradle/ gradle/
COPY backend/gradlew backend/build.gradle backend/settings.gradle ./

RUN chmod +x ./gradlew

# Download dependencies first
RUN ./gradlew dependencies --no-daemon

# Copy source code
COPY backend/src ./src

# Build the application
RUN ./gradlew build -x test --no-daemon

# Stage 2: Run
FROM eclipse-temurin:21-jre-alpine
WORKDIR /app
COPY --from=builder /app/build/libs/*.jar app.jar
EXPOSE 10000
# Este é o Dockerfile usado pelo Render (o de backend/ atende ao docker compose).
# SerialGC e compilação leve: a inicialização cai quase pela metade na instância gratuita.
ENTRYPOINT ["java", "-XX:+UseContainerSupport", "-Xmx256m", "-Xss512k", "-XX:MaxMetaspaceSize=128m", "-XX:+UseSerialGC", "-XX:TieredStopAtLevel=1", "-jar", "app.jar"]
