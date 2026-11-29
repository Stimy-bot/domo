# Azure CLI Authentication & Resource Setup

This guide documents the steps to authenticate with the Azure CLI, resolve subscription access, and initialize the Azure Resource Group and Container Registry for the **Domo** monorepo.

---

## 1. Authenticate with Azure CLI

Log in to your Microsoft Azure account:

```bash
az login
```

*(If a browser window does not open automatically, use the device code flow: `az login --use-device-code`.)*

### Troubleshooting: "No subscriptions found"
If your default directory does not have an active subscription attached:

```text
Retrieving tenants and subscriptions for the selection...
The following tenants don't contain accessible subscriptions. Use `az login --allow-no-subscriptions` to have tenant level access.
e49760e8-ce57-48eb-a533-571f2648cc95 'Default Directory'
No subscriptions found for patrick.totaldata.dominic@gmail.com.
```

1. Ensure you have created an active subscription (e.g., Free Trial or Pay-As-You-Go) in the [Azure Portal](https://portal.azure.com).
2. If your subscription belongs to a different tenant or directory, log in directly to that tenant:

```bash
# List available subscriptions across your tenants
az account list --output table

# Log in directly to a specific tenant
az login --tenant YOUR_TENANT_ID_OR_DOMAIN
```

---

## 2. Configure Your Active Subscription

Once your subscription is active and visible, select it as your default target for deployments:

### A. List Available Subscriptions
```bash
az account list --output table
```

### B. Set Your Active Subscription
You can select the subscription using either its **Subscription ID (GUID)** or **Subscription Name**:

```bash
# Using the Subscription ID
az account set --subscription "YOUR_SUBSCRIPTION_ID_GUID"

# Or using the Subscription Name
az account set --subscription "Pay-As-You-Go"
```

### C. Verify the Active Subscription
Confirm that the expected subscription is set as the default:

```bash
az account show --output table
```

---

## 3. Create Resource Group & Container Registry (ACR)

With an active subscription configured, create the `domo-rg` resource group and the `domoacr` container registry in `eastus`:

```bash
az group create --name domo-rg --location eastus
az acr create --resource-group domo-rg --name domoacr --sku Basic --admin-enabled true
az acr login --name domoacr
```
