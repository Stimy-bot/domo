# Run this build from the monorepo root:
# docker build -f apps/my_vite/Dockerfile -t my-vite .

FROM node:22-alpine AS build
WORKDIR /app

RUN corepack enable && corepack prepare pnpm@latest --activate

# Copy root workspace configurations
COPY pnpm-lock.yaml pnpm-workspace.yaml package.json ./
COPY apps/my_vite/package.json ./apps/my_vite/
COPY libs/ ./libs/

RUN pnpm install --frozen-lockfile

# Copy app source and build
COPY apps/my_vite/ ./apps/my_vite/
RUN pnpm --filter @domo/my_vite build

FROM nginx:alpine
COPY --from=build /app/apps/my_vite/dist /usr/share/nginx/html

EXPOSE 8080

RUN echo 'server { \
    listen 8080; \
    location / { \
        root /usr/share/nginx/html; \
        index index.html index.htm; \
        try_files $uri $uri/ /index.html; \
    } \
}' > /etc/nginx/conf.d/default.conf

CMD ["nginx", "-g", "daemon off;"]
