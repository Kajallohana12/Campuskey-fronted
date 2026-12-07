# CampusKey — Web Admin & Verification Portal (React 19 + Vite)

Standalone web frontend for **CampusKey** (Super Admin & Department Admin dashboards, Students Directory, Add Student, Admin Card Preview & Direct Issue, Security Guard QR Scanner, and public `/verify` link page).

## First-Time Setup (Download `node_modules`)
```powershell
npm install
```

## Run Locally
```powershell
npm run dev
```
- **Web URL:** `http://localhost:5173`
- **Default API URL:** `http://localhost:5253` (override via `$env:VITE_API_URL`)

## Run on Same Wi-Fi (for Phone `/verify` Testing)
```powershell
$ip = (Get-NetIPAddress -AddressFamily IPv4 -InterfaceAlias "Wi-Fi" | Select-Object -First 1).IPAddress
$env:VITE_API_URL="http://${ip}:5253"
npx vite --host 0.0.0.0 --port 5173
```

## Production Build & Lint
```powershell
npm run build
npm run lint
```
