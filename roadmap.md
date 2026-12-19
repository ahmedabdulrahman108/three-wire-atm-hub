# Roadmap

- [x] Move the Three Wire ATM portal into this project (pages, look, roles, data structure, photo storage)
- [ ] Bring over existing records (clients, locations, machines, visits, photos) — waits on the owner's exports from the original project
- [ ] Bring over existing accounts and roles — waits on the owner's users export (emails, original IDs, roles)
- [ ] Email notifications (not started; waits on the owner asking for it)
- [x] Photo zoom button in the enlarged photo
- [x] Control Visits: Edit (details + photos) and Delete for Admin, Team Leader and Operations Manager
- [x] New Reviewer account type: opens Control Visits and verifies only
- [x] Remove Visit ID and Verification Code from every page, export and the PDF report
- [x] Remove the Photos Review page; the bank reviews from Visits Report
- [x] Visits Report: pick a machine to see its details and step through its completed visits and photos
- [x] Monthly Visits Report: client filter, visits out of 12 per machine, machine and governorate achievement, zero-visit count
- [x] Monthly Visits Report: count visits immediately on upload regardless of status; keep 12 visits per month covered

- [x] Monthly report: remove redundant columns, manager-only zero-visit reasons, permanent removal, scoped bank read access, tests

## Current development stages
- [ ] Stage 1: isolate Admins and Team Leaders by bank/governorate; Operations Manager assigns access
- [ ] Enable the owner to assign/change banks and governorates himself in Users Permissions (no spreadsheet)
- [ ] Bulk machine import per bank — later stage, not started in this request
- [ ] Team hierarchy, welcome cards, governorate leaderboard and internal directions — later stage
- [ ] Review approval before bank visibility and quick correction reasons — later stage
- [ ] Temporary absence cover, bank next-machine/scroll review and overdue-machine alerts — later stage
