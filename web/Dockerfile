FROM node:22-alpine AS build
WORKDIR /app
COPY package*.json ./
RUN npm ci
COPY . .
RUN npm run build

FROM nginx:1.27-alpine
# A template: nginx fills in ${PROXY_KEY} from the environment when it starts.
COPY nginx.conf /etc/nginx/templates/default.conf.template
ENV PROXY_KEY=dev-proxy-key
COPY --from=build /app/dist /usr/share/nginx/html
EXPOSE 80
