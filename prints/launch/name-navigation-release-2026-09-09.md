# Editable names and interview navigation

Deployment: dpl_7kcN8S3e56cqKn3i5Lfrc2DnPir1
Stage: /tmp/pathfindr-names-release-20260909

Added Name on your map to Memory and Review. Customers can shorten a label or use a nickname. Empty or oversized headings are rejected at save; the original sourceName and coordinates are retained through renderer normalization, and future fact lookups use sourceName.

Colors, Place, Memory and Review are accessible buttons. Memory and Review require a selected place. Moving between steps persists the draft name, description and memory; interrupted fact requests can restart on return.

Validation: 48 unit tests passed, including normalization preserving a custom label, original source name and coordinates. Browser-tested renaming, moving to Colors, changing palette, returning to Memory, clicking Review and saving the custom name into the places list. Candidate release checks and public-content comparisons passed. Verified latest 243-file production baseline before focused staging and checked current alias before promotion. Game and homepage preserved; ordering remains disabled.
