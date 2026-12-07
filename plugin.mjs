export default async (api) => {
  const DEV = new URLSearchParams(window.location.search).get("dev") > 0;

  function log(...a) {
    if (!DEV) return;
    console.log(
      "%cVC",
      "background: blue; color: white; padding: 2px 4px; border-radius: 3px;",
      ...a,
    );
  }

  const STOREKEYMAP = api.getStoreBaseKey() + ".map";
  const STORAGE_KEY = "mapsettings";
  let activeStorageKey = STORAGE_KEY;
  let activeUpdateUrl;
  const readCurrentFromStorage = () =>
    api.getLocalStorage(
      activeStorageKey,
      activeStorageKey === STORAGE_KEY
        ? {}
        : api.getLocalStorage(STORAGE_KEY, {}),
    );
  const saveCurrentToStorage = (current) =>
    api.setLocalStorage(activeStorageKey, current);
  const resolveStyleResourceUrl = (resourceUrl, baseUrl) => {
    if (typeof resourceUrl !== "string") return resourceUrl;
    let protocol = "";
    let url = resourceUrl;
    if (url.startsWith("pmtiles://")) {
      protocol = "pmtiles://";
      url = url.substring(protocol.length);
    }
    if (/^[a-z][a-z\d+.-]*:/i.test(url)) return protocol + url;
    const resolvedUrl = new URL(url, baseUrl).toString();
    return (
      protocol +
      resolvedUrl.replace(/%7B([^%{}]+)%7D/gi, (match) => {
        return `{${match.slice(3, -3)}}`;
      })
    );
  };
  const resolveStyleUrls = (style, baseUrl) => {
    if (!style || typeof style !== "object") return style;
    if (style.sprite) {
      style.sprite = Array.isArray(style.sprite)
        ? style.sprite.map((sprite) => ({
            ...sprite,
            url: resolveStyleResourceUrl(sprite.url, baseUrl),
          }))
        : resolveStyleResourceUrl(style.sprite, baseUrl);
    }
    if (style.glyphs) {
      style.glyphs = resolveStyleResourceUrl(style.glyphs, baseUrl);
    }
    const resolveSource = (source) => {
      if (!source || typeof source !== "object") return;
      if (source.url) {
        source.url = resolveStyleResourceUrl(source.url, baseUrl);
      }
      if (Array.isArray(source.tiles)) {
        source.tiles = source.tiles.map((tileUrl) =>
          resolveStyleResourceUrl(tileUrl, baseUrl),
        );
      }
    };
    if (Array.isArray(style.sources)) {
      style.sources.forEach(resolveSource);
    } else if (style.sources && typeof style.sources === "object") {
      Object.values(style.sources).forEach(resolveSource);
    }
    if (Array.isArray(style.imports)) {
      style.imports.forEach((styleImport) => {
        if (styleImport.url) {
          styleImport.url = resolveStyleResourceUrl(styleImport.url, baseUrl);
        }
      });
    }
    return style;
  };
  const normalizeParameters = (params) => {
    if (!Array.isArray(params)) return [];
    return params
      .map((parameter) => {
        let type = parameter.type;
        if (!type) {
          if (typeof parameter.default === "string") type = "STRING";
          if (typeof parameter.default === "boolean") type = "BOOLEAN";
          if (typeof parameter.default === "number") type = "NUMBER";
        }
        return { ...parameter, type };
      })
      .filter((parameter) => parameter.name && parameter.type);
  };
  const getParameterValues = (params, current) => {
    const values = {};
    for (const parameter of params) {
      values[parameter.name] = current[parameter.name] ?? parameter.default;
    }
    return values;
  };
  let styleFunction;
  let styleFunctionBaseUrl;
  let styleModuleOptions = {};
  const getStyleFunctionValues = (current) => ({
    ...getParameterValues(parameters, current),
    ...styleModuleOptions,
  });
  const getStyleFunctionStyle = (current) =>
    resolveStyleUrls(
      styleFunction(getStyleFunctionValues(current)),
      styleFunctionBaseUrl,
    );
  let startUpdateFlow = async () => {};
  let activationPromptedUrl;
  let activeActivationId = 0;
  const requestUpdate = async (updateUrl, action) => {
    let base = api.getBaseUrl();
    if (base.endsWith("/")) base = base.slice(0, -1);
    const query = new URLSearchParams({ url: updateUrl, action });
    const controller = new AbortController();
    const timeout = action === "download" ? 1800000 : 70000;
    const timer = setTimeout(() => controller.abort(), timeout);
    let response;
    try {
      response = await fetch(`${base}/api/update?${query}`, {
        signal: controller.signal,
      });
    } catch (error) {
      if (controller.signal.aborted) {
        throw new Error("The chart update request timed out.");
      }
      throw error;
    } finally {
      clearTimeout(timer);
    }
    const result = await response.json();
    if (!response.ok || result.status === "error") {
      throw new Error(result.message || `HTTP ${response.status}`);
    }
    return result;
  };
  const normalizeUpdateCheck = (result) => {
    if (typeof result.present === "boolean") return result;
    return {
      ...result,
      present: result.localMissing !== true,
      currentSizeBytes: result.currentSizeBytes ?? null,
      onlineSizeBytes: result.onlineSizeBytes ?? result.sizeBytes ?? null,
      onlineDate: result.onlineDate ?? result.newDate ?? null,
      updateNeeded: result.available ?? (result.localMissing ? true : null),
      remoteCheckSucceeded: result.remoteCheckSucceeded ?? true,
    };
  };
  const promptForMissingUpdate = async (updateUrl, activationId) => {
    if (
      activationId !== activeActivationId ||
      activationPromptedUrl === updateUrl
    )
      return;
    activationPromptedUrl = updateUrl;
    try {
      const check = normalizeUpdateCheck(
        await requestUpdate(updateUrl, "check"),
      );
      if (activationId !== activeActivationId) return;
      if (check.present) {
        activationPromptedUrl = undefined;
        return;
      }
      await startUpdateFlow(updateUrl, undefined, check, false);
    } catch (error) {
      if (activationId === activeActivationId)
        activationPromptedUrl = undefined;
      log("chart file presence check failed", error);
    }
  };

  const name = api.getPluginName();

  log(`${name} plugin loaded`);

  //helper to sort found features by their distance to the click point
  const computeDistance = (allFeatures, point) => {
    allFeatures.forEach((feature) => {
      let dst = 0;
      for (let k of ["lat", "lon"]) {
        const fk = "_" + k;
        if (!(fk in feature) || !(k in point)) return;
        dst += (feature[fk] - point[k]) * (feature[fk] - point[k]);
      }
      feature._distance = dst;
    });
  };
  //sort the features
  const allFeaturesSort = (a, b) => {
    if (a._gtype != b._gtype) {
      if (a._gtype === "point") return -1;
      if (b._gtype === "point") return 1;
    }
    if (a._distance == undefined) return 1;
    if (b._distance == undefined) return -1;
    if (a._distance > b._distance) return 1;
    if (a._distance < b._distance) return -1;
    const al = (a.layer || "").toLowerCase() === "lights";
    const bl = (b.layer || "").toLowerCase() === "lights";
    if (al === bl) return 0;
    if (al) return -1;
    return 1;
  };

  //collect the most important features
  const FVWHITELIST = ["color"];
  const collectFeatures = (allFeatures, startIndex) => {
    const rt = {
      _index: startIndex,
    };
    if (startIndex < 0 || startIndex >= allFeatures.length) return rt;
    const dst = allFeatures[startIndex]._distance;
    if (dst == undefined) return rt;
    while (dst === allFeatures[startIndex]._distance) {
      const feature = allFeatures[startIndex];
      if (!feature) continue;
      if (feature._lat != undefined && feature._lon != undefined) {
        rt._lon = feature._lon;
        rt._lat = feature._lat;
      }
      let layer = feature.layer;
      if (!layer) layer = "<none>";
      const data = {};
      for (let vk in feature) {
        if (vk.startsWith("_")) continue;
        if (vk === vk.toUpperCase() || FVWHITELIST.indexOf(vk) >= 0) {
          data[vk] = feature[vk];
        }
      }
      rt[layer] = { ...rt[layer], ...data };
      startIndex++;
    }
    rt._index = startIndex;
    return rt;
  };

  //build a simple HTML info for a feature
  const buildHtmlInfo = (allFeatures) => {
    let rt = '<div class="freenauticalFeatureList">\n';
    allFeatures.forEach((feature) => {
      if (!feature) return;
      rt += '<div class="featureInfoHtml">\n';
      for (let k in feature) {
        if (k.startsWith("_")) continue;
        rt += `<div class="featureAttr">${api.escapeHtml(k)}:${api.escapeHtml(feature[k])}</div>\n`;
      }
      rt += "</div>\n";
    });
    rt += "</div>\n";
    return rt;
  };
  //format a list of features that have been found
  //and return one summary info with light/buoy and and HTML list of all features
  const featureListFormatter = (features, point) => {
    computeDistance(features, point);
    features.sort(allFeaturesSort);

    const overview = collectFeatures(features, 0);
    if (overview._index > 0) {
      const userInfo = {};
      for (let k in overview) {
        if (k.toLowerCase().startsWith("boy")) {
          if (userInfo.buoy) continue;
          const n = overview[k].OBJNAM || "";
          const c = overview[k].color || "";
          if (n || c) {
            userInfo.buoy = `${n} ${c}`;
          }
        } else if (k.toLowerCase() === "lights") {
          if (userInfo.light) continue;
          const c = overview[k].color || "";
          const g = overview[k].SIGGRP || "";
          if (c || g) {
            userInfo.light = `${c} ${g}`;
          }
        }
      }
      userInfo.htmlInfo = buildHtmlInfo(features);
      if (overview._lat != undefined && overview._lon != undefined) {
        userInfo.position = { lat: overview._lat, lon: overview._lon };
      }
      return userInfo;
    }
  };

  /* functions to allow the user to adapt map settings
       this includes a widget, a dialog and a user map layer config
       JSON styles use MapLibre's globalState; function styles are regenerated with their settings.
       It will only work if the style supports those settings, of course.
       If you have multiple styles with different handled options
       you could add this information to the layer options in the chart definitions
       */
  let storeMap = (map) => {};
  let unsetMap = () => {};
  //parameters that the user can modify, read from style.state or styleFunction.params
  let parameters = [];
  let closefunction;
  if (api.getAvNavVersion() >= 20260115) {
    //save the map to the internal store to make it accessible
    //by widgets and to trigger widget re-render
    storeMap = (map) => {
      log(`${name} set map`);
      api.setStoreData(STOREKEYMAP, map);
      //read the settings we save to local storage
      const current = readCurrentFromStorage();
      const supportedParameters = new Set(
        parameters.map((parameter) => parameter.name),
      );
      for (let k in current) {
        if (!supportedParameters.has(k)) delete current[k];
      }
      //Function-based styles are generated with their values before the map is created.
      if (!styleFunction) setMapStateValues(current);
    };
    //remove the map from the internal store
    //!!important to call to avoid the map remaining active when not being used
    unsetMap = () => {
      log(`${name} unset map`);
      api.setStoreData(STOREKEYMAP, undefined);
      //reset the parameters
      parameters = [];
      styleFunction = undefined;
      styleFunctionBaseUrl = undefined;
      styleModuleOptions = {};
    };
    //set a global state at the map if it is available
    const setMapStateValue = (name, value) => {
      const map = api.getStoreData(STOREKEYMAP);
      if (!map) return;
      map.setGlobalStateProperty(name, value);
    };
    //set multiple global state values
    const setMapStateValues = (current) => {
      for (let n in current) {
        setMapStateValue(n, current[n]);
      }
    };
    //get a current global state value
    const getMapStateValue = (name, defaultv) => {
      const map = api.getStoreData(STOREKEYMAP);
      if (!map) return defaultv;
      return (map.getGlobalState() || {})[name] ?? defaultv;
    };

    startUpdateFlow = async (
      updateUrl,
      ev,
      initialCheck,
      showCurrentStatus = true,
    ) => {
      const showResult = (text) =>
        api.showDialog(
          {
            title: "Chart update",
            text,
            buttons: [{ name: "ok", shortText: "OK" }],
          },
          ev,
        );
      let closeProgress;
      try {
        closeProgress = await api.showDialog(
          {
            title: "Chart update",
            text: "Checking local chart and online update details...",
            buttons: [{ name: "cancel", shortText: "Close" }],
          },
          ev,
        );
        const check = normalizeUpdateCheck(
          initialCheck || (await requestUpdate(updateUrl, "check")),
        );
        if (typeof closeProgress === "function") closeProgress();
        closeProgress = undefined;
        const describeMetadata = (label, date, sizeBytes) => {
          const details = [];
          if (date) details.push(date);
          if (Number.isFinite(sizeBytes)) {
            details.push(`${(sizeBytes / 1000000).toFixed(1)} MB`);
          }
          return details.length ? `${label} ${details.join(", ")}` : undefined;
        };
        const metadata = [
          check.present
            ? describeMetadata(
                "local",
                check.currentDate,
                check.currentSizeBytes,
              )
            : undefined,
          describeMetadata("online", check.onlineDate, check.onlineSizeBytes),
        ].filter(Boolean);
        const metadataText = metadata.length ? ` (${metadata.join("; ")})` : "";
        if (!check.remoteCheckSucceeded) {
          const localStatus = check.present
            ? "A local chart file is installed."
            : "No local chart file is installed; an update is needed.";
          await showResult(
            `${localStatus}${metadataText} ${check.message || "Could not check the update server."}`,
          );
          return;
        }
        if (check.updateNeeded === false) {
          if (!showCurrentStatus) return;
          const currentMessage = (
            check.message || "The chart is already up to date."
          ).replace(/\.$/, "");
          await showResult(`${currentMessage}${metadataText}.`);
          return;
        }
        if (check.updateNeeded === null) {
          const currentMessage = (
            check.message ||
            "Could not determine whether a chart update is available."
          ).replace(/\.$/, "");
          await showResult(`${currentMessage}${metadataText}.`);
          return;
        }
        const confirmationText = `${check.message || "A chart update is available."}${metadataText} Download it now?`;
        let closeConfirmation;
        closeConfirmation = await api.showDialog(
          {
            title: "Chart update",
            text: confirmationText,
            buttons: [
              { name: "cancel", shortText: "Cancel" },
              {
                name: "download",
                shortText: "Download",
                onClick: async () => {
                  if (typeof closeConfirmation === "function")
                    closeConfirmation();
                  try {
                    const result = await requestUpdate(updateUrl, "download");
                    await showResult(
                      `${result.message || "Chart download completed."} Please reload the chart to use the downloaded file.`,
                    );
                  } catch (error) {
                    await showResult(`Download failed: ${error.message}`);
                  }
                },
              },
            ],
          },
          ev,
        );
      } catch (error) {
        if (typeof closeProgress === "function") closeProgress();
        await showResult(`Update check failed: ${error.message}`);
      }
    };

    //show a parameter dialog to allow the user to adapt map settings
    //will be called by click on the settings widget
    const showDialog = async (ev) => {
      if (closefunction) {
        closefunction();
        closefunction = undefined;
      }
      //collect the current values from the map
      const currentValues = {};
      if (styleFunction) {
        Object.assign(
          currentValues,
          getParameterValues(parameters, readCurrentFromStorage()),
        );
      } else {
        for (let p of parameters) {
          currentValues[p.name] = getMapStateValue(p.name, p.default);
        }
      }
      const applyValues = (values) => {
        saveCurrentToStorage(values);
        if (styleFunction) {
          const map = api.getStoreData(STOREKEYMAP);
          if (map) map.setStyle(getStyleFunctionStyle(values));
        } else {
          setMapStateValues(values);
        }
        for (let k in values) {
          log(`${name} update map set ${k}=${values[k]}`);
        }
      };
      //build the list of buttons to show
      //any button be default closes the dialog
      //click handlers will get the current values as second parameter
      const buttons = [
        { name: "cancel" },
        {
          name: "ok",
          onClick: (ev, nv) => {
            applyValues(nv);
          },
        },
      ];
      if (api.getAvNavVersion() >= 20260117) {
        //any callback can return changed values
        //this way we can implement a simple reset to defaults
        //by returning an object with all defaults
        const defaults = {};
        for (let p of parameters) {
          if (p.default !== undefined) {
            defaults[p.name] = p.default;
          }
        }
        //we only show the reset button if
        //there are any defaults
        //we must set close to false to keep the dialog open
        if (Object.keys(defaults).length > 0) {
          buttons.splice(0, 0, {
            name: "DBReset",
            onClick: (ev) => {
              applyValues(defaults);
              return defaults;
            },
          });
        }
      }
      if (activeUpdateUrl) {
        const updateUrl = activeUpdateUrl;
        buttons.unshift({
          name: "updateChart",
          shortText: "Update",
          onClick: async () => startUpdateFlow(updateUrl, ev),
        });
      }
      const dialogParam = {
        title: "Map Settings",
        parameters: parameters,
        values: currentValues,
        buttons: buttons,
        onClose: () => {
          closefunction = undefined;
        },
      };
      closefunction = await api.showDialog(dialogParam, ev);
    };
    api.registerUserButton(
      {
        name: "ui",
        shortText: "Map",
        longText: "Map Settings",
        icon: "compass.svg",
        storeKeys: {
          visible: STOREKEYMAP,
        },
        updateFunction: (state) => {
          return {
            visible:
              !!state.visible && (parameters.length > 0 || !!activeUpdateUrl),
          };
        },
        onClick: async (ev) => await showDialog(ev),
      },
      "navpage",
    );
  }
  //register a map layer with the name plugin_freenautical
  //options are the parameters of the layer definition
  //when you regsiter the charts
  api.registerUserMapLayer(
    "maplibreVector",
    "vector",
    async (options, context, chartOptions) => {
      log("UML", options, context, chartOptions);
      const layerUpdateUrl =
        typeof options?.update === "string" && options.update
          ? options.update
          : undefined;
      const activationId = ++activeActivationId;
      let activatedMap;
      let symbolFunction;
      activeUpdateUrl = layerUpdateUrl;
      activationPromptedUrl = undefined;
      parameters = [];
      styleFunction = undefined;
      styleFunctionBaseUrl = undefined;
      styleModuleOptions =
        options?.styleModuleOptions &&
        typeof options.styleModuleOptions === "object" &&
        !Array.isArray(options.styleModuleOptions)
          ? options.styleModuleOptions
          : {};
      log("SMO", styleModuleOptions);
      const style = options?.maplibre?.style;
      const styleModule = options?.styleModule;
      const styleModuleUrl =
        typeof styleModule === "string" && styleModule
          ? new URL(styleModule, api.getBaseUrl())
          : undefined;
      const symbolModule = options?.symbolModule;
      const symbolModuleUrl =
        typeof symbolModule === "string" && symbolModule
          ? new URL(symbolModule, api.getBaseUrl())
          : undefined;
      styleFunctionBaseUrl = styleModuleUrl;
      const settingsID = `${chartOptions?.name || "chart"}.${options?.name || "layer"}`;
      activeStorageKey = `${STORAGE_KEY}.${encodeURIComponent(settingsID)}`;
      let updatedMapLibreOptions;
      if (options && options.maplibre) {
        if (symbolModuleUrl) {
          symbolModuleUrl.searchParams.set("t", Date.now());
          const symbolModule = await import(symbolModuleUrl.toString());
          symbolFunction = symbolModule.default;
          if (typeof symbolFunction !== "function") {
            throw new Error(
              `Map symbol module ${symbolModuleUrl} must have a default image function`,
            );
          }
        }
        if (styleModuleUrl) {
          styleModuleUrl.searchParams.set("t", Date.now());
          const styleModule = await import(styleModuleUrl.toString());
          styleFunction = styleModule.default;
          if (typeof styleFunction !== "function") {
            throw new Error(
              `Map style module ${styleModuleUrl} must have a default style function`,
            );
          }
          parameters = normalizeParameters(styleFunction.params).filter(
            (parameter) => !Object.hasOwn(styleModuleOptions, parameter.name),
          );
          log("style", getStyleFunctionStyle(readCurrentFromStorage()));
          updatedMapLibreOptions = {
            ...options.maplibre,
            style: getStyleFunctionStyle(readCurrentFromStorage()),
          };
        } else if (style && style.state) {
          // Style-state metadata describes the settings exposed for JSON styles.
          for (let k in style.state) {
            let v = style.state[k].default;
            let type = style.state[k].type;
            let list = style.state[k].list;
            let description = style.state[k].description;
            if (!type) {
              if (typeof v == "string") type = "STRING";
              if (typeof v == "boolean") type = "BOOLEAN";
              if (typeof v == "number") type = "NUMBER";
            }
            if (type) {
              parameters.push({
                name: k,
                type: type,
                default: v,
                list: list,
                description: description,
              });
            }
          }
        }
      }
      if (layerUpdateUrl)
        void promptForMissingUpdate(layerUpdateUrl, activationId);
      return {
        ...(updatedMapLibreOptions
          ? { options: { maplibre: updatedMapLibreOptions } }
          : {}),
        // featureListFormatter: (featureList, point, context) => featureListFormatter(featureList, point),
        loadCallback: (map, context) => {
          log("map libre loaded", map);
          activatedMap = map;
          if (symbolFunction) {
            log("SF", symbolFunction);
            if (typeof map.setMissingStyleImageResolver === "function") {
              map.setMissingStyleImageResolver(async (id) => {
                const img = await symbolFunction(id);
                if (!img || map.hasImage(id)) return;
                const { pixelRatio = 1, ...imageData } = img;
                map.addImage(id, imageData, { pixelRatio });
              });
              // workaround to reload the style to activate image resolver
              map.setStyle(map.getStyle(), { diff: false });
            } else {
              console.warn(
                `MapLibre does not support a missing style image resolver; symbols from ${symbolModuleUrl} are unavailable`,
              );
            }
          }
          storeMap(map);
        },
        finalizeFunction: (context) => {
          if (
            typeof activatedMap?.setMissingStyleImageResolver === "function"
          ) {
            activatedMap.setMissingStyleImageResolver(null);
          }
          activatedMap = undefined;
          if (activeActivationId === activationId) {
            activeUpdateUrl = undefined;
            activationPromptedUrl = undefined;
            activeActivationId++;
          }
          unsetMap();
        },
      };
    },
  );
};
