# Two-developer GitHub workflow

- `main`: stable, tested code.
- Developer 1 branch: `feature/player-experience`
  - Player join, waiting, question and completion screens.
  - Player reconnect and mobile responsiveness.
- Developer 2 branch: `feature/admin-dashboard`
  - Admin dashboard, question upload UX, session controls and rope animation.
- Shared integration branch: `develop`
  - Backend API contracts, Socket.IO events, scoring tests and integration.

Workflow:
1. Pull latest `develop`.
2. Create a feature branch.
3. Commit only work actually performed, using messages such as `feat(player): add answer submission view`.
4. Push branch and open a pull request to `develop`.
5. Review API contract and run tests before merge.
6. Merge tested `develop` into `main` for release.

Never fabricate commit history. Each developer should commit their own real work.
