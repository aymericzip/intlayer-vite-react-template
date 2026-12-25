# Runs the app behind `intlayer live`, on any container host: the content and
# the feature flags changed in Intlayer Studio arrive without a rebuild.
# Set INTLAYER_CLIENT_ID and INTLAYER_CLIENT_SECRET on the running container.
FROM node:24-slim

WORKDIR /app

COPY package.json ./
# Changes with each Intlayer release: the cached install is then redone
ADD https://registry.npmjs.org/-/package/intlayer/dist-tags /tmp/intlayer-dist-tags.json
RUN npm install --no-audit --no-fund

COPY . .
# Public origin of the site: canonical URLs, hreflang links and the sitemap.
ARG SITE_URL=https://vite-react.intlayer.org
# The access key is only known by the running container: this placeholder is
# replaced by its public id when the container starts.
RUN INTLAYER_CLIENT_ID=__INTLAYER_CLIENT_ID_32_CHARS___ VITE_SITE_URL=$SITE_URL npm run build

ENV NODE_ENV=production

# PORT changes it
EXPOSE 80
CMD ["node", "scripts/startContainer.ts"]
