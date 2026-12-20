$ErrorActionPreference = 'Stop'
Set-Location $PSScriptRoot
# Let Windows resolve Atlas records when Node's SRV resolver times out.
$cluster = node -r dotenv/config -p "new URL(process.env.DATABASE_PASSWORD).hostname"
if ($LASTEXITCODE -ne 0) { throw 'Check DATABASE_PASSWORD in .env' }
$servers = Resolve-DnsName "_mongodb._tcp.$cluster" -Type SRV -DnsOnly |
    Where-Object Type -eq SRV |
    ForEach-Object { "$($_.NameTarget):$($_.Port)" }
$options = (Resolve-DnsName $cluster -Type TXT -DnsOnly | Where-Object Type -eq TXT).Strings -join ''
if (!$servers -or !$options) { throw 'Missing MongoDB Atlas DNS records' }
node -r dotenv/config -e '
const uri = new URL(process.env.DATABASE_PASSWORD)
if (uri.protocol !== "mongodb+srv:") throw Error("Expected an Atlas SRV URI")
const params = new URLSearchParams(process.argv[2])
for (const [key, value] of uri.searchParams) params.set(key, value)
params.set("tls", "true")
process.env.DATABASE_PASSWORD = `mongodb://${uri.username}:${uri.password}@${process.argv[1]}${uri.pathname || "/"}?${params}`
require("./app.js")
' ($servers -join ',') $options
