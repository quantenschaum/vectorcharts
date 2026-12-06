# Vector Charts Plugin for AvNav

[AvNav](https://github.com/wellenvogel/avnav) plugin to access online and offline vector charts based on [maplibre](https://maplibre.org/) and [pmtiles](https://pmtiles.io/).

The plugin requires at least AvNav version 20261102 as it uses the new plugin interfaces. It is also usable for AvNav on Android.

Rendering the charts in the browser with maplibre delivers a crisp display at any zoom level and upright labels and symbols, even in head-up mode.

![screenshot](screenshot.png)

Chart features like lights can be disabled and quality information may be shown if present.

![quality](quality.png)

## Installation

Download the ZIP from the releases and upload it into AvNav.

## Charts

You can use the online charts out of the box.
For the offline charts, the data files have to be downloaded. To do this, just call `make` in the plugin directory.

If you want US charts, too, call `make us`.

## Technical Details

### Chart and layer registration

The chart catalog in `plugin.json` defines the available charts and their layers (see the [AvNav chart definition docs](https://www.wellenvogel.net/software/avnav/newDoc/latest/en/special/charts.html#insertingdefs)). Vector chart layers use this plugin's `plugin_vector` profile, registered in `plugin.mjs` on top of AvNav's MapLibre vector layer. Layers can use remote style URLs, inline styles, or a style module. `useproxy` controls whether requests are routed through AvNav's proxy, for services that do not allow cross-origin requests.

`plugin.mjs` contains a feature-list formatter implementation, but its registration is currently commented out.

### Function-based chart styles

A layer can use a JavaScript ES module to generate its MapLibre style. Set `styleModule` to the module path relative to the plugin base URL. The module must default-export a function that returns a MapLibre style specification. The plugin imports and calls this function when the layer is activated and calls it again when the user changes settings.

A module-backed layer in `plugin.json` looks like this:

```json
{
  "name": "main",
  "minzoom": 6,
  "maxzoom": 18,
  "profile": "plugin_vector",
  "styleModule": "charts/fnc.mjs",
  "styleModuleOptions": {
    "tileurl": "pmtiles://fnc-de.pmtiles"
  },
  "style": {
    "version": 8,
    "sources": {},
    "layers": []
  }
}
```

The inline `style` object is a placeholder: it prevents AvNav from falling back to `style.json`, and the plugin replaces it with the generated style before creating the map. No layer `url` is needed for a module-backed style. The FNC-DE, FNC-NL, and FNC-US chart definitions all reuse `charts/fnc.mjs`, with a different `styleModuleOptions.tileurl` for each tile archive.

#### UI parameters and fixed module options

A style function can expose a `params` array describing controls for the Map Settings dialog. Each entry can include `name`, `type`, `default`, `displayName`, `description`, and `list`. For example:

```js
const params = [
  {
    name: "showlabels",
    type: "BOOLEAN",
    default: true,
    displayName: "Labels",
    description: "Show buoy and beacon labels",
  },
];

export default function style({ showlabels = true, tileurl = null }) {
  return {
    version: 8,
    sources: {
      s57: { type: "vector", url: tileurl },
    },
    layers: [],
  };
}

style.params = params;
```

Only entries in `style.params` appear as user-editable settings. `styleModuleOptions` is a separate object on the layer definition for values that should be fixed in `plugin.json` rather than exposed in the dialog. The plugin passes the stored/UI parameter values and then merges in `styleModuleOptions`, so fixed options take precedence on name conflicts. The style function must declare each option it reads (such as `tileurl`) in its arguments; adding a property to the options object does not create a variable in the function.

UI parameter values are saved in browser storage under a key based on the chart name and layer name, so layers that reuse the same module have independent settings. The Map Settings dialog applies changes to the active map. Reset stores and applies the declared defaults, then closes the dialog. For AvNav-loaded JSON styles, dialog parameters can instead be declared through the style's `state` entries; the plugin updates those values through MapLibre global state.

#### Updating offline chart files

A layer can declare an `update` URL. A single check reports whether the local file is present, its size and date, the online size and date when available, and whether an update is needed. Dates are displayed as `YYYY-MM-DD`. If the online check fails, the response still includes local file details; update status is unknown for an installed file and remains needed if the local file is missing. On activation, the plugin opens the update confirmation when the local file is missing; the Map Settings dialog also offers an update button for the active layer. Downloads are written to a temporary file before replacing the destination. After a successful download, a dialog asks the user to reload the chart to use the new file. A URL fragment can specify a plugin-relative destination, for example `https://freenauticalchart.net/vector/fnc-de.pmtiles#charts/fnc-de.pmtiles`; without a fragment, the URL's filename is saved beside `plugin.json`. Only update URLs declared in `plugin.json` are accepted by the API endpoint.

#### Style resource URLs

Relative sprite, glyph, source URL/tile, and imported-style URLs returned by a style module are resolved against the module URL. This applies both when the style is first created and when settings regenerate it, so a relative value such as `sprite: "icons"` continues to work after a dialog change. Absolute URLs and the `pmtiles://` protocol are preserved, as are MapLibre URL-template placeholders such as `{z}` and `{fontstack}`. For a PMTiles source, include the protocol, for example `url: "pmtiles://chart.pmtiles"`.

#### Generated missing symbols

A layer can set `symbolModule` to a module whose default export generates images for MapLibre's missing-style-image resolver. Its signature is `imageGenerator(id)`: it returns either `null` for an unsupported ID or an image object containing `width`, `height`, `data`, and optional `pixelRatio`. The plugin registers returned images with `map.addImage`. For example, Seekarte uses `"symbolModule": "charts/symbols.mjs"`.

The resolver is attached from `loadCallback`, after MapLibre's initial load. If symbols were already requested before registration, the plugin includes a commented `map.setStyle(map.getStyle(), { diff: false })` workaround; enabling it forces a style/source reload so MapLibre requests those images again.

Regular JSON/YAML styles remain supported: AvNav loads and parses the style document, and the plugin reads dialog parameters from its `state` entries. Module styles use the function's `params` array instead. The server reads chart definitions from `plugin.json` when the plugin starts, so restart AvNav after changing chart definitions there; the modules themselves are imported when the chart layer is activated.

## Building

To build you just need to create a zip with `make build`. Any downloaded data files will be included.
