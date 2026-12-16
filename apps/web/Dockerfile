FROM node:22.24.0-alpine AS build
WORKDIR /app
COPY package.json package-lock.json ./
COPY apps/api/package.json apps/api/package.json
COPY apps/web/package.json apps/web/package.json
RUN npm ci --workspace web --include-workspace-root --ignore-scripts --no-audit --no-fund
COPY apps/web ./apps/web
RUN NODE_ENV=production npm run build -w web

FROM node:22.24.0-alpine
WORKDIR /app
ENV NODE_ENV=production
ENV HOST=0.0.0.0
ENV PORT=1788
COPY --from=build /app/apps/web/.output ./.output
USER node
EXPOSE 1788
CMD ["node", ".output/server/index.mjs"]
