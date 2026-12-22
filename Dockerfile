FROM node:24-bookworm-slim@sha256:57701ab7c5e907b8a28c043c4ae5dad66156fc2016bc05602f07d688cf2c0202 AS ui
WORKDIR /build/frontend
COPY frontend/package*.json ./
RUN npm ci --no-audit --no-fund
COPY frontend/ ./
RUN npm run build:cloud && test -s dist/index.html

FROM maven:3.9-eclipse-temurin-21@sha256:99e61abcff91a9b1333463bd8451fb18495d6eba9250ac66a338b518f8278320 AS build
WORKDIR /build/backend
COPY backend/pom.xml .
COPY backend/src ./src
COPY --from=ui /build/frontend/dist /build/frontend/dist
RUN mvn -B -ntp package && jar tf target/supportops-0.1.0.jar | grep -qx BOOT-INF/classes/static/index.html

FROM eclipse-temurin:21-jre-jammy@sha256:c49679030e6d840bd2ec87f6f0fe4bef44f788db4b80128c2b09f71563aa1a7f
WORKDIR /app
COPY --from=build --chown=10001:10001 /build/backend/target/supportops-0.1.0.jar app.jar
USER 10001:10001
EXPOSE 10000
ENTRYPOINT ["java","-XX:+UseSerialGC","-XX:MaxRAMPercentage=45","-XX:ActiveProcessorCount=2","-XX:+ExitOnOutOfMemoryError","-jar","app.jar","--spring.profiles.active=prod"]
