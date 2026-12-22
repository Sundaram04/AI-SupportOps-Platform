FROM node:24-bookworm-slim AS ui
WORKDIR /build/frontend
COPY frontend/package*.json ./
RUN npm ci --no-audit --no-fund
COPY frontend/ ./
RUN npm run build:cloud && test -s dist/index.html

FROM maven:3.9-eclipse-temurin-21 AS build
WORKDIR /build/backend
COPY backend/pom.xml .
COPY backend/src ./src
COPY --from=ui /build/frontend/dist /build/frontend/dist
RUN mvn -B -ntp package && jar tf target/supportops-0.1.0.jar | grep -qx BOOT-INF/classes/static/index.html

FROM eclipse-temurin:21-jre-jammy
WORKDIR /app
COPY --from=build --chown=10001:10001 /build/backend/target/supportops-0.1.0.jar app.jar
USER 10001:10001
EXPOSE 10000
ENTRYPOINT ["java","-XX:+UseSerialGC","-XX:MaxRAMPercentage=45","-XX:ActiveProcessorCount=2","-XX:+ExitOnOutOfMemoryError","-jar","app.jar","--spring.profiles.active=prod"]
