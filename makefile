SHELL=/bin/bash
VERSION=$(shell jq -r .version plugin.json)

build: vectorcharts
	rm  -f vectorcharts-$(VERSION).zip
	zip -r vectorcharts-$(VERSION).zip $<

vectorcharts: $(wildcard plugin.* charts/*)
	rm -rf $@
	# mkdir $@
	# cp -r ./* $@ || true
	rsync -hrtl ./* $@ --exclude *.pmtiles --exclude extra/ --exclude __*

clean:
	rm -rf *.zip vectorcharts

cleaner: clean
	rm -f charts/*.pmtiles

update:
	make -B de nl

charts/%.pmtiles:
	URL=https://freenauticalchart.net/vector/$(patsubst charts/%.pmtiles,%.pmtiles,$@); \
	MOD=$$(curl -sI $$URL | grep -i last-modified | sed 's/^[^:]*:[[:space:]]*//') ; \
	REMOTE=$$(date -d "$$MOD" +%s); LOCAL=$$(date -r $@ +%s); \
	if [ ! -f $@ ] || (( $$REMOTE > $$LOCAL )); then \
		wget -O $@- $$URL && mv $@- $@; \
	else \
		echo "$@ is up to date"; \
	fi

de: charts/fnc-de.pmtiles
nl: charts/fnc-nl.pmtiles
us: charts/noaa.pmtiles

charts/seekarte.mjs:
	wget -O $@ https://seekarte.org/js/style.js
	sed -i 's/export function buildStyle/export default function buildStyle/' $@
	# @printf '%s\n' \
	# 	'const style = buildStyle({' \
	# 	'  theme: "day",' \
	# 	'  safety: 2,' \
	# 	'  rockSafety: null,' \
	# 	'  prefix: "day:",' \
	# 	'  base: "https://seekarte.org",' \
	# 	'  pmtiles: false,' \
	# 	'  layers: {' \
	# 	'    areas: true,' \
	# 	'    contours: true,' \
	# 	'    labels: true,' \
	# 	'    land: true,' \
	# 	'    sectors: true,' \
	# 	'    soundings: true,' \
	# 	'  },' \
	# 	'});' \
	# 	'' \
	# 	'console.log(JSON.stringify(style, null, 2));' >> "$@"

seekarte: seekarte.js
	node $< > charts/seekarte.json

check: check-js check-py

check-js: $(wildcard *.mjs */*.mjs)
	eslint --no-eslintrc --env browser,node,es6 --parser-options '{"sourceType":"module","ecmaVersion":2022}' --rule 'no-undef:error' --rule 'no-unused-vars:warn' --rule 'no-unreachable:error' --rule 'no-dupe-keys:error' --rule 'valid-typeof:error' --rule 'no-redeclare:error' --rule 'no-self-assign:error' --rule 'no-duplicate-case:error' --rule 'no-fallthrough:error' --rule 'no-unsafe-finally:error' --rule 'no-constant-condition:error' $^
	for f in $^; do node --check "$$f" || exit; done
	node --input-type=module -e 'globalThis.window = { location: { search: "" } }; await import("./plugin.mjs");'

check-py: $(wildcard *.py)
	python3 -m py_compile $^
	python3 -m ruff check --ignore E501 $^
	python3 -m flake8 --jobs=1 --ignore=E501,W503 $^
	mypy --ignore-missing-imports $^
