# Azure Deployment Guide (Azure PostgreSQL + Azure Container Apps)

## 1. Provision Azure Database for PostgreSQL – Flexible Server

```bash
RESOURCE_GROUP="rg-partdna-prod"
LOCATION="centralindia"
PG_SERVER="partdna-pg-server"
PG_ADMIN="partdnaadmin"
PG_PASS="<StrongPassword123!>"
PG_DB="partdna"

az group create --name $RESOURCE_GROUP --location $LOCATION

az postgres flexible-server create \
  --resource-group $RESOURCE_GROUP \
  --name $PG_SERVER \
  --location $LOCATION \
  --admin-user $PG_ADMIN \
  --admin-password $PG_PASS \
  --sku-name Standard_B1ms \
  --tier Burstable \
  --version 16 \
  --storage-size 32 \
  --public-access 0.0.0.0

az postgres flexible-server db create \
  --resource-group $RESOURCE_GROUP \
  --server-name $PG_SERVER \
  --database-name $PG_DB
```

Your `DATABASE_URL` will be:
```text
postgresql+asyncpg://partdnaadmin:<StrongPassword123!>@partdna-pg-server.postgres.database.azure.com:5432/partdna?ssl=require
```

## 2. Build & Push Container to Azure Container Registry (ACR)

```bash
ACR_NAME="partdnaacr"

az acr create \
  --resource-group $RESOURCE_GROUP \
  --name $ACR_NAME \
  --sku Basic \
  --admin-enabled true

az acr build \
  --registry $ACR_NAME \
  --image partdna-backend:latest .
```

## 3. Deploy to Azure Container Apps

```bash
ACA_ENV="partdna-aca-env"
ACA_APP="partdna-backend-api"

az containerapp env create \
  --name $ACA_ENV \
  --resource-group $RESOURCE_GROUP \
  --location $LOCATION

az containerapp create \
  --name $ACA_APP \
  --resource-group $RESOURCE_GROUP \
  --environment $ACA_ENV \
  --image "$ACR_NAME.azurecr.io/partdna-backend:latest" \
  --registry-server "$ACR_NAME.azurecr.io" \
  --target-port 8000 \
  --ingress external \
  --min-replicas 1 \
  --max-replicas 3 \
  --env-vars \
    ENVIRONMENT=production \
    AUTO_SEED_ON_STARTUP=true \
    DATABASE_URL="postgresql+asyncpg://$PG_ADMIN:$PG_PASS@$PG_SERVER.postgres.database.azure.com:5432/$PG_DB?ssl=require" \
    HINDSIGHT_API_URL="https://api.hindsight.vectorize.io" \
    HINDSIGHT_API_KEY="<your-hindsight-key>" \
    HINDSIGHT_BANK_ID="partdna-hackathon-bank" \
    GROQ_API_KEY="<your-groq-key>" \
    GROQ_MODEL="qwen/qwen3-32b" \
    ALLOWED_ORIGINS="http://localhost:5173,https://<your-lovable-app>.lovable.app"
```

