FROM public.ecr.aws/lambda/nodejs:22
WORKDIR ${LAMBDA_TASK_ROOT}
COPY package.json package-lock.json ./
COPY frontend/package.json frontend/
COPY backend/package.json backend/
COPY shared shared/
COPY lambdas lambdas/
RUN npm ci --omit=dev --workspace=backend --workspace=shared --no-audit --no-fund
COPY backend/src backend/src/
CMD ["lambdas/ticket-generator/index.handler"]
