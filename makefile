SHELL=/bin/bash
VERSION=$(shell grep version pyproject.toml | cut -d' ' -f3)
NAME=$(shell grep name pyproject.toml | cut -d' ' -f3)

build: $(NAME)
	rm -f $<-$(VERSION).zip
	zip -r $<-$(VERSION).zip $<

$(NAME): $(wildcard plugin.* charts/*)
	rm -rf $@
	rsync -hrtl ./* $@ --exclude *.pmtiles --exclude extra/ --exclude __*
	sed -i "s/^__version__.*/__version__ = \"$(VERSION)\"/" $@/plugin.py
	sed -i "s/\(.*\"version\":\).*\"/\1 \"$(VERSION)\"/" $@/plugin.json

clean:
	rm -rf *.zip $(NAME) __* .*_cache

cleaner: clean
	rm -f */*.pmtiles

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

charts/seekarte.mjs: seekarte.style.js
	wget -O $@ https://seekarte.org/js/style.js
	sed -i 's/export function buildStyle/export default function buildStyle/' $@
	cat $< >> $@

charts/symbols.mjs: seekarte.symbols.js
	wget -O $@ https://seekarte.org/js/symbols.js
	cat $< >> $@

seekarte:
	make -B charts/seekarte.mjs charts/symbols.mjs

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
