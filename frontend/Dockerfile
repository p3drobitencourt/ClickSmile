FROM node:22-alpine AS build

WORKDIR /app

COPY package*.json ./
RUN npm ci

COPY . .
RUN npm run build -- --configuration production --output-path dist/site

FROM nginx:1.27-alpine

COPY nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=build /app/dist/site/ /usr/share/nginx/html/
# No Docker o próprio nginx repassa o WebSocket ao backend (mesma origem).
RUN find /usr/share/nginx/html -name runtime.json -exec sh -c 'echo "{\"backendUrl\":\"/\"}" > "$1"' _ {} \;

EXPOSE 80

CMD ["nginx", "-g", "daemon off;"]