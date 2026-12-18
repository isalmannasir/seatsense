# Starting a new product pod
1. Chief of Staff adds the product to `hq/priorities.md` and `hq/portfolio.json`.
2. Muhammad creates the private repo nexlsolutionsllc/<product> (one repo per product); DevOps loads this kit into it, sets branch protection on `main`, and wires shared packages from the HQ repo (nexlsolutionsllc/nexl-software-house, `packages/`, published to GitHub Packages).
3. PM writes `docs/prd.md`; Chief Architect and Security review the design and threat model.
4. Tech Lead creates the first sprint's tickets.
5. Pod starts with PM, Tech Lead, Designer, Frontend, Backend. Add Integration, Mobile, AI only if the PRD needs them.
