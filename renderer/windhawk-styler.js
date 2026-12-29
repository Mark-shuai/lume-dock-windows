/* Lume Dock — Built-in Windhawk Styler Glass Config Generator
 * Zero DLL injection: generates live, Dock-theme-synced Windhawk Styler configs
 * for Windows 11 Start Menu Styler & Notification Center Styler (24H2/25H2 redesigned + classic).
 * Usable both in browser (window.windhawkStyler) and Node unit tests (module.exports).
 */
(function initWindhawkStyler(globalScope) {
  const START_MENU_MOD_ID = 'windows-11-start-menu-styler';
  const NOTIF_CENTER_MOD_ID = 'windows-11-notification-center-styler';
  const WINDHAWK_HOME_URL = 'https://windhawk.net/';
  const MOD_URLS = Object.freeze({
    [START_MENU_MOD_ID]: 'https://windhawk.net/mods/windows-11-start-menu-styler',
    [NOTIF_CENTER_MOD_ID]: 'https://windhawk.net/mods/windows-11-notification-center-styler',
  });

  const VALID_PRESETS = Object.freeze(['follow-dock', 'liquid-glass', 'translucent', 'frosted-acrylic']);

  function clamp(value, min, max, fallback) {
    const n = Number(value);
    if (!Number.isFinite(n)) return fallback;
    return Math.max(min, Math.min(max, n));
  }

  function parseHexRgb(hex, fallback) {
    if (typeof hex !== 'string') return fallback;
    const cleaned = hex.trim().replace(/^#/, '');
    if (/^[0-9a-fA-F]{6}$/.test(cleaned)) {
      return {
        r: parseInt(cleaned.slice(0, 2), 16),
        g: parseInt(cleaned.slice(2, 4), 16),
        b: parseInt(cleaned.slice(4, 6), 16),
      };
    }
    if (/^[0-9a-fA-F]{3}$/.test(cleaned)) {
      return {
        r: parseInt(cleaned[0] + cleaned[0], 16),
        g: parseInt(cleaned[1] + cleaned[1], 16),
        b: parseInt(cleaned[2] + cleaned[2], 16),
      };
    }
    return fallback;
  }

  function mixRgb(a, b, ratio) {
    const t = clamp(ratio, 0, 1, 0);
    return {
      r: Math.round(a.r + (b.r - a.r) * t),
      g: Math.round(a.g + (b.g - a.g) * t),
      b: Math.round(a.b + (b.b - a.b) * t),
    };
  }

  function byteHex(n) {
    return clamp(Math.round(n), 0, 255, 0).toString(16).padStart(2, '0').toUpperCase();
  }

  function toArgbHex(alpha01, rgb) {
    const a = byteHex(clamp(alpha01, 0, 1, 0.35) * 255);
    return `#${a}${byteHex(rgb.r)}${byteHex(rgb.g)}${byteHex(rgb.b)}`;
  }

  function resolveIsDark(settings = {}, options = {}) {
    if (typeof options.isDark === 'boolean') return options.isDark;
    const theme = String(settings.theme || 'dark').toLowerCase();
    if (theme === 'light') return false;
    if (theme === 'dark') return true;
    try {
      if (typeof document !== 'undefined' && document.documentElement?.dataset?.theme) {
        return document.documentElement.dataset.theme !== 'light';
      }
      if (typeof window !== 'undefined' && typeof window.matchMedia === 'function') {
        return !window.matchMedia('(prefers-color-scheme: light)').matches;
      }
    } catch {}
    return true;
  }

  function resolveStyleProfile(settings = {}, options = {}) {
    const rawPreset = String(options.preset || settings.windhawkGlassPreset || 'follow-dock');
    const preset = VALID_PRESETS.includes(rawPreset) ? rawPreset : 'follow-dock';
    const isDark = resolveIsDark(settings, options);
    const glassStyle = ['classic', 'acrylic', 'liquid'].includes(settings.glassStyle)
      ? settings.glassStyle
      : 'classic';
    const glassTexture = String(settings.glassTexture || 'none');
    const dockOpacity = clamp(settings.glassOpacity, 0, 85, 35);
    const dockBlur = clamp(settings.glassBlur, 0, 48, 28);
    const dockRadius = clamp(settings.glassRadius, 0, 44, 22);
    const dockHighlight = clamp(settings.glassHighlight, 0, 100, 65);
    const dockBorderWidth = Math.round(clamp(settings.dockBorderWidth, 0, 4, 1));
    const dockBorderColor = String(settings.dockBorderColor || 'auto').trim();
    const accentRgb = parseHexRgb(settings.accentColor, { r: 10, g: 132, b: 255 });
    const gradStartRgb = parseHexRgb(settings.dockGradStart, accentRgb);

    const tintedTextures = new Set(['aurora', 'prism', 'mesh', 'gradient', 'custom-gradient', 'iridescent', 'neon']);
    const hasAccentWash = tintedTextures.has(glassTexture) || dockBorderColor === 'accent';
    const baseDark = { r: 24, g: 29, b: 39 };
    const baseLight = { r: 244, g: 247, b: 252 };
    const washColor = glassTexture === 'custom-gradient' || glassTexture === 'gradient' ? gradStartRgb : accentRgb;
    const baseRgb = isDark
      ? (hasAccentWash ? mixRgb(baseDark, washColor, 0.14) : baseDark)
      : (hasAccentWash ? mixRgb(baseLight, washColor, 0.09) : baseLight);

    let blur = dockBlur;
    let mainAlpha = isDark ? (0.18 + (dockOpacity / 85) * 0.48) : (0.40 + (dockOpacity / 85) * 0.36);
    let innerAlpha = isDark ? Math.max(0.12, mainAlpha * 0.56) : Math.max(0.28, mainAlpha * 0.68);
    let flyoutAlpha = isDark ? Math.min(0.76, mainAlpha + 0.14) : Math.min(0.84, mainAlpha + 0.12);
    let radius = Math.round(clamp(dockRadius * 0.86, 10, 26, 18));
    let specular = glassStyle === 'liquid';
    let borderWidth = dockBorderWidth;

    if (preset === 'follow-dock') {
      if (glassStyle === 'liquid') {
        blur = Math.round(clamp(dockBlur * 0.65, 10, 24, 16));
        mainAlpha = isDark ? Math.max(0.16, mainAlpha * 0.78) : Math.max(0.34, mainAlpha * 0.84);
        radius = Math.round(clamp(Math.max(dockRadius * 0.92, 18), 14, 28, 22));
        borderWidth = Math.max(1, borderWidth);
      } else if (glassStyle === 'acrylic') {
        blur = Math.round(clamp(Math.max(dockBlur, 26), 20, 40, 30));
        mainAlpha = isDark ? Math.min(0.70, mainAlpha + 0.08) : Math.min(0.80, mainAlpha + 0.08);
      } else {
        blur = Math.round(clamp(dockBlur, 12, 36, 24));
      }
    } else if (preset === 'liquid-glass') {
      specular = true;
      blur = 14;
      mainAlpha = isDark ? 0.24 : 0.42;
      innerAlpha = isDark ? 0.14 : 0.30;
      flyoutAlpha = isDark ? 0.44 : 0.62;
      radius = 22;
      borderWidth = Math.max(1, borderWidth);
    } else if (preset === 'translucent') {
      specular = false;
      blur = 25;
      mainAlpha = isDark ? 0.20 : 0.38;
      innerAlpha = isDark ? 0.12 : 0.24;
      flyoutAlpha = isDark ? 0.34 : 0.52;
      radius = 16;
      borderWidth = dockBorderWidth > 0 ? 1 : 0;
    } else if (preset === 'frosted-acrylic') {
      specular = false;
      blur = 34;
      mainAlpha = isDark ? 0.50 : 0.68;
      innerAlpha = isDark ? 0.26 : 0.42;
      flyoutAlpha = isDark ? 0.64 : 0.78;
      radius = 16;
      borderWidth = Math.max(1, borderWidth);
    }

    const highlightFactor = clamp(dockHighlight / 100, 0.15, 1, 0.65);
    const whiteRgb = { r: 255, g: 255, b: 255 };
    const darkInkRgb = { r: 30, g: 41, b: 59 };
    const borderRgb = dockBorderColor === 'accent'
      ? accentRgb
      : (/^#[0-9a-fA-F]{3,6}$/.test(dockBorderColor) ? parseHexRgb(dockBorderColor, whiteRgb) : (isDark ? whiteRgb : darkInkRgb));

    const edgeTopAlpha = specular
      ? (isDark ? 0.28 + highlightFactor * 0.26 : 0.55 + highlightFactor * 0.30)
      : (isDark ? 0.14 + highlightFactor * 0.14 : 0.12 + highlightFactor * 0.10);
    const edgeMidAlpha = specular
      ? (isDark ? 0.08 + highlightFactor * 0.08 : 0.16 + highlightFactor * 0.12)
      : (isDark ? 0.08 + highlightFactor * 0.08 : 0.08 + highlightFactor * 0.06);
    const edgeBottomAlpha = specular
      ? (isDark ? 0.18 + highlightFactor * 0.16 : 0.36 + highlightFactor * 0.20)
      : (isDark ? 0.10 + highlightFactor * 0.10 : 0.09 + highlightFactor * 0.08);

    const borderTopHex = toArgbHex(edgeTopAlpha, borderRgb);
    const borderMidHex = toArgbHex(edgeMidAlpha, borderRgb);
    const borderBottomHex = toArgbHex(edgeBottomAlpha, borderRgb);

    const borderBrush = specular || dockBorderColor === 'auto'
      ? `<LinearGradientBrush StartPoint="0,0" EndPoint="0,1"><GradientStop Color="${borderTopHex}" Offset="0.0"/><GradientStop Color="${borderMidHex}" Offset="0.35"/><GradientStop Color="${borderMidHex}" Offset="0.7"/><GradientStop Color="${borderBottomHex}" Offset="1.0"/></LinearGradientBrush>`
      : `<SolidColorBrush Color="${borderTopHex}"/>`;

    const tintHex = toArgbHex(mainAlpha, baseRgb);
    const innerTintHex = toArgbHex(innerAlpha, isDark ? { r: 14, g: 18, b: 26 } : { r: 255, g: 255, b: 255 });
    const flyoutTintHex = toArgbHex(flyoutAlpha, baseRgb);
    const hoverHex = toArgbHex(isDark ? 0.16 : 0.10, isDark ? whiteRgb : darkInkRgb);
    const pressedHex = toArgbHex(isDark ? 0.24 : 0.15, accentRgb);
    const accentEdgeHex = toArgbHex(isDark ? 0.42 : 0.36, accentRgb);

    return {
      preset,
      isDark,
      glassStyle,
      specular,
      blur: Math.round(clamp(blur, 4, 40, 24)),
      opacityPercent: Math.round(mainAlpha * 100),
      radius: Math.round(clamp(radius, 8, 28, 18)),
      innerRadius: Math.round(clamp(radius - 6, 6, 18, 10)),
      borderWidth: Math.round(clamp(borderWidth, 0, 3, 1)),
      tintHex,
      innerTintHex,
      flyoutTintHex,
      hoverHex,
      pressedHex,
      accentEdgeHex,
      borderBrush,
    };
  }

  function yamlScalar(value) {
    const str = String(value ?? '');
    if (str === '') return '""';
    const needsQuotes =
      /[\r\n\t]/.test(str) ||
      /^\s|\s$/.test(str) ||
      /^[\-\?\:\,\[\]\{\}\#\&\*\!\|\>\'\"\%\@\`]/.test(str) ||
      /:\s/.test(str) ||
      /\s#/.test(str) ||
      /^(?:true|false|null|yes|no|on|off|~)$/i.test(str);
    if (!needsQuotes) return str;
    return `"${str.replace(/\\/g, '\\\\').replace(/"/g, '\\"')}"`;
  }

  function toWindhawkYaml(config) {
    const lines = [];
    lines.push(`theme: ${yamlScalar(config.theme ?? '')}`);
    if (typeof config.disableNewStartMenuLayout === 'string') {
      lines.push(`disableNewStartMenuLayout: ${yamlScalar(config.disableNewStartMenuLayout)}`);
    }
    if (Array.isArray(config.styleConstants) && config.styleConstants.length > 0) {
      lines.push('styleConstants:');
      for (const item of config.styleConstants) {
        lines.push(`  - ${yamlScalar(item)}`);
      }
    }
    if (Array.isArray(config.controlStyles) && config.controlStyles.length > 0) {
      lines.push('controlStyles:');
      for (const block of config.controlStyles) {
        lines.push(`  - target: ${yamlScalar(block.target)}`);
        lines.push('    styles:');
        for (const styleLine of block.styles || []) {
          lines.push(`      - ${yamlScalar(styleLine)}`);
        }
      }
    }
    return `${lines.join('\n')}\n`;
  }

  function toWindhawkFlatEntries(config) {
    const entries = [];
    entries.push({ key: 'theme', value: String(config.theme ?? '') });
    if (typeof config.disableNewStartMenuLayout === 'string') {
      entries.push({ key: 'disableNewStartMenuLayout', value: config.disableNewStartMenuLayout });
    }
    const constants = Array.isArray(config.styleConstants) ? config.styleConstants : [];
    constants.forEach((item, index) => {
      entries.push({ key: `styleConstants[${index}]`, value: String(item) });
    });
    const styles = Array.isArray(config.controlStyles) ? config.controlStyles : [];
    styles.forEach((block, i) => {
      entries.push({ key: `controlStyles[${i}].target`, value: String(block.target || '') });
      (block.styles || []).forEach((rule, j) => {
        entries.push({ key: `controlStyles[${i}].styles[${j}]`, value: String(rule) });
      });
    });
    return entries;
  }

  function toWindhawkFlatJson(config) {
    const out = {};
    for (const { key, value } of toWindhawkFlatEntries(config)) {
      out[key] = value;
    }
    return `${JSON.stringify(out, null, 2)}\n`;
  }

  function buildStartMenuConfig(settings = {}, options = {}) {
    const p = resolveStyleProfile(settings, options);
    const borderThickness = p.borderWidth > 0 ? String(p.borderWidth) : '0';
    const frameStyles = [
      'Background:=$LumeBgBrush',
      `CornerRadius=${p.radius}`,
      `BorderThickness=${borderThickness}`,
    ];
    if (p.borderWidth > 0) frameStyles.push('BorderBrush:=$LumeBorderBrush');

    const searchStyles = [
      'Background:=$LumeInnerBrush',
      `CornerRadius=${p.innerRadius}`,
      `BorderThickness=${p.borderWidth > 0 ? '1' : '0'}`,
    ];
    if (p.borderWidth > 0) searchStyles.push('BorderBrush:=$LumeBorderBrush');

    const flyoutStyles = [
      'Background:=$LumeFlyoutBrush',
      `CornerRadius=${Math.max(10, p.radius - 4)}`,
      `BorderThickness=${p.borderWidth > 0 ? '1' : '0'}`,
    ];
    if (p.borderWidth > 0) flyoutStyles.push('BorderBrush:=$LumeBorderBrush');

    const config = {
      theme: '',
      disableNewStartMenuLayout: '',
      styleConstants: [
        `LumeBgBrush=<WindhawkBlur BlurAmount="${p.blur}" TintColor="${p.tintHex}"/>`,
        `LumeInnerBrush=<WindhawkBlur BlurAmount="${Math.max(8, Math.round(p.blur * 0.72))}" TintColor="${p.innerTintHex}"/>`,
        `LumeFlyoutBrush=<WindhawkBlur BlurAmount="${p.blur}" TintColor="${p.flyoutTintHex}"/>`,
        `LumeBorderBrush=${p.borderBrush}`,
        `LumeHoverBrush=<SolidColorBrush Color="${p.hoverHex}"/>`,
        `LumePressedBrush=<SolidColorBrush Color="${p.pressedHex}"/>`,
        `LumeAccentBorder=<SolidColorBrush Color="${p.accentEdgeHex}"/>`,
      ],
      controlStyles: [
        {
          target: 'Border#AcrylicBorder',
          styles: frameStyles,
        },
        {
          target: 'Border#AcrylicOverlay',
          styles: ['Visibility=Collapsed'],
        },
        {
          target: 'Border#AppBorder',
          styles: frameStyles,
        },
        {
          target: 'Border#AccentAppBorder',
          styles: frameStyles,
        },
        {
          target: 'Border#LayerBorder, Border#AccentLayerBorder',
          styles: ['Visibility=Collapsed'],
        },
        {
          target: 'Border#BorderElement',
          styles: searchStyles,
        },
        {
          target: 'StartDocked.SearchBoxToggleButton#StartMenuSearchBox > Grid > Border#BorderElement',
          styles: searchStyles,
        },
        {
          target: 'Border#TaskbarSearchBackground',
          styles: searchStyles,
        },
        {
          target: 'StartMenu.CategoryControl > Grid > Border',
          styles: [
            'Background:=$LumeInnerBrush',
            `CornerRadius=${p.innerRadius}`,
          ],
        },
        {
          target: 'Border#ContentBorder@CommonStates > Grid > Border#BackgroundBorder',
          styles: [
            'Background@PointerOver:=$LumeHoverBrush',
            'Background@Pressed:=$LumePressedBrush',
            'BorderBrush@PointerOver:=$LumeAccentBorder',
            `CornerRadius=${Math.max(8, p.innerRadius)}`,
          ],
        },
        {
          target: 'StartDocked.NavigationPaneButton#UserTileButton > Grid@CommonStates > Border',
          styles: [
            'Background@PointerOver:=$LumeHoverBrush',
            'Background@Pressed:=$LumePressedBrush',
            `CornerRadius=${Math.max(8, p.innerRadius)}`,
          ],
        },
        {
          target: 'StartDocked.NavigationPaneButton#PowerButton > Grid@CommonStates > Border',
          styles: [
            'Background@PointerOver:=$LumeHoverBrush',
            'Background@Pressed:=$LumePressedBrush',
            `CornerRadius=${Math.max(8, p.innerRadius)}`,
          ],
        },
        {
          target: 'MenuFlyoutPresenter > Border',
          styles: flyoutStyles,
        },
        {
          target: 'ToolTip > ContentPresenter#LayoutRoot',
          styles: [
            'Background:=$LumeFlyoutBrush',
            `CornerRadius=${Math.max(8, p.innerRadius - 2)}`,
          ],
        },
        {
          target: 'Border#DropShadow',
          styles: ['Visibility=Collapsed'],
        },
        {
          target: 'Border#StartDropShadow',
          styles: ['Visibility=Collapsed'],
        },
        {
          target: 'Border#RootGridDropShadow',
          styles: ['Visibility=Collapsed'],
        },
        {
          target: 'Border#RightCompanionDropShadow',
          styles: ['Visibility=Collapsed'],
        },
      ],
    };

    const entries = toWindhawkFlatEntries(config);
    return {
      modId: START_MENU_MOD_ID,
      modUrl: MOD_URLS[START_MENU_MOD_ID],
      profile: p,
      config,
      entries,
      yaml: toWindhawkYaml(config),
      json: toWindhawkFlatJson(config),
    };
  }

  function buildNotificationCenterConfig(settings = {}, options = {}) {
    const p = resolveStyleProfile(settings, options);
    const borderThickness = p.borderWidth > 0 ? `${p.borderWidth},${p.borderWidth},${p.borderWidth},${p.borderWidth}` : '0,0,0,0';
    const cardStyles = [
      'Background:=$LumeBgBrush',
      `CornerRadius=${p.radius}`,
      `BorderThickness=${borderThickness}`,
    ];
    if (p.borderWidth > 0) cardStyles.push('BorderBrush:=$LumeBorderBrush');

    const flyoutStyles = [
      'Background:=$LumeFlyoutBrush',
      `CornerRadius=${Math.max(10, p.radius - 4)}`,
      `BorderThickness=${p.borderWidth > 0 ? '1,1,1,1' : '0,0,0,0'}`,
      'Padding=2,4,2,4',
    ];
    if (p.borderWidth > 0) flyoutStyles.push('BorderBrush:=$LumeBorderBrush');

    const config = {
      theme: '',
      styleConstants: [
        `LumeBgBrush=<WindhawkBlur BlurAmount="${p.blur}" TintColor="${p.tintHex}"/>`,
        `LumeInnerBrush=<WindhawkBlur BlurAmount="${Math.max(8, Math.round(p.blur * 0.72))}" TintColor="${p.innerTintHex}"/>`,
        `LumeFlyoutBrush=<WindhawkBlur BlurAmount="${p.blur}" TintColor="${p.flyoutTintHex}"/>`,
        `LumeBorderBrush=${p.borderBrush}`,
        `LumeHoverBrush=<SolidColorBrush Color="${p.hoverHex}"/>`,
      ],
      controlStyles: [
        {
          target: 'Grid#NotificationCenterGrid',
          styles: cardStyles,
        },
        {
          target: 'Grid#CalendarCenterGrid',
          styles: cardStyles,
        },
        {
          target: 'ScrollViewer#CalendarControlScrollViewer',
          styles: ['Background=Transparent'],
        },
        {
          target: 'Border#CalendarHeaderMinimizedOverlay',
          styles: ['Background=Transparent'],
        },
        {
          target: 'ActionCenter.FocusSessionControl#FocusSessionControl > Grid#FocusGrid',
          styles: ['Background=Transparent'],
        },
        {
          target: 'Grid#ControlCenterRegion',
          styles: cardStyles,
        },
        {
          target: 'Windows.UI.Xaml.Controls.Grid#L1Grid > Border',
          styles: ['Background:=<SolidColorBrush Color="Transparent"/>'],
        },
        {
          target: 'Windows.UI.Xaml.Controls.Grid#MediaTransportControlsRegion',
          styles: cardStyles,
        },
        {
          target: 'Grid#MediaTransportControlsRoot',
          styles: ['Background:=<SolidColorBrush Color="Transparent"/>'],
        },
        {
          target: 'ContentPresenter#PageContent',
          styles: ['Background:=<SolidColorBrush Color="Transparent"/>'],
        },
        {
          target: 'ContentPresenter#PageContent > Grid > Border',
          styles: ['Background:=<SolidColorBrush Color="Transparent"/>'],
        },
        {
          target: 'QuickActions.ControlCenter.AccessibleWindow#PageWindow > ContentPresenter > Grid#FullScreenPageRoot',
          styles: ['Background:=<SolidColorBrush Color="Transparent"/>'],
        },
        {
          target: 'QuickActions.ControlCenter.AccessibleWindow#PageWindow > ContentPresenter > Grid#FullScreenPageRoot > ContentPresenter#PageHeader',
          styles: ['Background:=<SolidColorBrush Color="Transparent"/>'],
        },
        {
          target: 'Border#JumpListRestyledAcrylic',
          styles: [
            ...cardStyles,
            'Margin=-2,-2,-2,-2',
          ],
        },
        {
          target: 'MenuFlyoutPresenter > Border',
          styles: flyoutStyles,
        },
      ],
    };

    const entries = toWindhawkFlatEntries(config);
    return {
      modId: NOTIF_CENTER_MOD_ID,
      modUrl: MOD_URLS[NOTIF_CENTER_MOD_ID],
      profile: p,
      config,
      entries,
      yaml: toWindhawkYaml(config),
      json: toWindhawkFlatJson(config),
    };
  }

  function buildWindhawkBundle(settings = {}, options = {}) {
    const startMenu = buildStartMenuConfig(settings, options);
    const notificationCenter = buildNotificationCenterConfig(settings, options);
    return {
      windhawkUrl: WINDHAWK_HOME_URL,
      profile: startMenu.profile,
      startMenu,
      notificationCenter,
    };
  }

  const api = {
    START_MENU_MOD_ID,
    NOTIF_CENTER_MOD_ID,
    WINDHAWK_HOME_URL,
    MOD_URLS,
    VALID_PRESETS,
    resolveStyleProfile,
    toWindhawkYaml,
    toWindhawkFlatEntries,
    toWindhawkFlatJson,
    buildStartMenuConfig,
    buildNotificationCenterConfig,
    buildWindhawkBundle,
  };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = api;
  }
  if (globalScope) {
    globalScope.windhawkStyler = api;
  }
})(typeof window !== 'undefined' ? window : globalThis);
