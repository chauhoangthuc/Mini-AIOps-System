# WPF frontend audit (source-only)

Date: 2026-12-03. Default branch `main` @ `44a8c259`. No Windows build executed for this audit.

## Confirmed in repository
- `ChatOps/ChatOps.csproj` targets `net10.0-windows`, enables `UseWPF`.
- `ChatOps/Views/`: Overview, Devices, Device Detail/Editor, Incidents, Incident Detail, Replay, Reports, Login, Sidebar.
- `ChatOps/ViewModel/`: MVVM screens, async commands, request approval and selection logic.
- `ChatOps/Services/GuardianApi.cs`: HTTP client for proposed `/api/v1`, 20-second timeout, bearer session token in memory, 401 session expiry; HTTP error handling for 403, 409, 410.
- `ChatOps/Model/Contracts.cs`: typed records for Session, Device, Incident, Evidence, ReplayResult, Weekly.
- `ChatOps/README.md`: proposed backend contract, no local service, no seed credentials/data.

## Important gaps
- The documented backend endpoints have **no implementation in current main**.
- No Python Endpoint, diagnosis/RAG or learning worker in main.
- No CI workflows or verified Windows build before this PR.
- ViewModels currently use explicit HTTP `Get` calls; although real-time WSS is in architecture, no WPF real-time subscription is verified here.
- Replay code reads stored events and can animate steps; it does **not** demonstrate real incident evidence until backend is integrated.
- Reports view expects Weekly response; no actual metrics model/training/reporting service on main.
- UI responsiveness and security of runtime environment are not established by this source-only review.

## Suggested first QA cases
- Windows clean restore/build .NET 10.
- No configured API URL; correct guidance; fails safe.
- Login bad/good session; 401 resets state; 403/409/410 recovers.
- Device offline/stale + empty data.
- Human approval: TTL expires, duplicate decision, concurrency and reconnection.
- Task completed while health probe fails => Incident not marked resolved.
- Replay with missing snapshots/evidence and report week with no data.
