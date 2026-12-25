# Oracle Cloud Always Free Deployment (`Grandmaster Club`)

Runs the complete single-module app (Next.js 16 + Node/Express 5 + `/ws` WebSockets + native ARM64 Stockfish NNUE + Caddy automatic HTTPS/`wss://`) 24/7 for **\$0**.

---

## 1. Create Your Always Free VM

1. Sign up at [cloud.oracle.com](https://www.oracle.com/cloud/free/) (home region is permanent — pick a region near your players).
2. Go to **Compute → Instances → Create instance**:
   - **Image**: `Ubuntu 24.04` (ARM64 / `aarch64`)
   - **Shape**: **`VM.Standard.A1.Flex`** (`Ampere` — select up to **4 OCPUs** and **24 GB RAM**, Always Free eligible)
   - **Boot Volume**: `50 GB` (Always Free includes up to `200 GB` total)
   - **SSH Keys**: Upload or save the generated private key (`.key`)
3. *(If you see "Out of host capacity")*: Try another Availability Domain (AD-1 / AD-2 / AD-3), start with `2 OCPUs / 12 GB RAM` (still plenty!), or retry later.

---

## 2. Open Ports `80` and `443` in OCI Console

Oracle blocks HTTP/HTTPS by default at the network layer:
- **Networking → Virtual Cloud Networks → `<your VCN>` → `<your Subnet>` → Security List → Add Ingress Rules**:
  - Source CIDR: `0.0.0.0/0` | Protocol: `TCP` | Destination Port Range: `80`
  - Source CIDR: `0.0.0.0/0` | Protocol: `TCP` | Destination Port Range: `443`
  - *(Optional HTTP/3)* Source CIDR: `0.0.0.0/0` | Protocol: `UDP` | Destination Port Range: `443`

*(The setup script below also opens `80`/`443` in Ubuntu's local `iptables`.)*

---

## 3. (Recommended) Free Domain for HTTPS & `wss://`

Create a free subdomain at [duckdns.org](https://www.duckdns.org/) (e.g., `myclub.duckdns.org`) and point it to your OCI instance's **Public IPv4 address**. Caddy automatically obtains and renews a free Let's Encrypt TLS certificate (`https://` + `wss://`).

---

## 4. Deploy on the VM

SSH into your VM:
```bash
ssh -i /path/to/oracle.key ubuntu@YOUR_PUBLIC_IP
```

Clone your repository and run the setup script:
```bash
git clone https://github.com/YOUR_ORG/YOUR_REPO.git ~/stockfish
cd ~/stockfish/deploy/oracle
chmod +x setup-oci.sh
./setup-oci.sh
```

Edit `.env.oci` (set `DOMAIN=myclub.duckdns.org` for HTTPS, or leave `:80` to test over plain HTTP IP first):
```bash
nano .env.oci
```

Build and launch (compiles native ARM64 Stockfish, downloads `nn-c4ea7c94357a.nnue`, builds Next.js, starts Caddy):
```bash
sudo docker compose up -d --build
```

*(First build takes ~3–5 minutes on ARM64; subsequent runs restart in seconds.)*

---

## 5. Verify & Operate

```bash
# Check container health
sudo docker compose ps

# Follow server logs
sudo docker compose logs -f grandmaster-club

# Check API & active engine binary
curl http://localhost/api/engine/status

# Update after pushing new code
cd ~/stockfish && git pull && cd deploy/oracle && sudo docker compose up -d --build
```

Open `https://myclub.duckdns.org` (or `http://YOUR_PUBLIC_IP` if using `:80`).

### Notes
- **Plain HTTP `:80` vs HTTPS**: Helmet's default CSP includes `upgrade-insecure-requests`, so browsers on `http://YOUR_IP` may try to upgrade asset requests to HTTPS. Use a free **DuckDNS** subdomain (`DOMAIN=myclub.duckdns.org`) so Caddy serves real HTTPS + `wss://` automatically; `:80` is mainly for quick `curl http://localhost/api/health` checks.
- **AMD 1 GB Micro fallback**: If Ampere A1 is out of capacity and you use `VM.Standard.E2.1.Micro` (1 GB RAM), add a 2 GB swapfile first and set `STOCKFISH_THREADS=1`, `STOCKFISH_HASH_MB=32`, `STOCKFISH_BOT_MAX_THREADS=1`, `STOCKFISH_BOT_MAX_HASH_MB=64` in `.env.oci`.
- **GPLv3**: Remember to keep your modified Stockfish `src/` changes (`simd.h`, `position.cpp`) publicly accessible in your repo if distributing or hosting publicly.
- **No accidental charges**: Stay within Always Free limits (`<= 4 OCPUs`, `<= 24 GB RAM` total across A1 instances, `<= 200 GB` total block/boot storage).
