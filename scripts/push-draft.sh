#!/usr/bin/env bash
# Commits one draft folder of the checkout in ./data and pushes it to the data branch.
# Needs DRAFT and GH_TOKEN.
set -euo pipefail

cd data
result=$(mktemp -d)
cp -r "drafts/$DRAFT/." "$result"
auth="AUTHORIZATION: basic $(printf 'x-access-token:%s' "$GH_TOKEN" | base64 -w0)"
git config user.name 'github-actions[bot]'
git config user.email '41898282+github-actions[bot]@users.noreply.github.com'

# Rebuilt on top of the branch instead of rebased: the app may have changed or removed the draft.
for _ in 1 2 3 4 5; do
	git -c "http.https://github.com/.extraheader=$auth" fetch --depth 1 origin data
	git reset --hard FETCH_HEAD
	git clean -fdq
	if [ ! -f "drafts/$DRAFT/job.json" ]; then
		echo 'The draft was discarded.'
		exit 0
	fi
	cp -r "$result/." "drafts/$DRAFT"
	git add "drafts/$DRAFT"
	git diff --cached --quiet && exit 0
	git commit -qm "Draft: $DRAFT"
	git -c "http.https://github.com/.extraheader=$auth" push origin HEAD:data && exit 0
	sleep 5
done
exit 1
