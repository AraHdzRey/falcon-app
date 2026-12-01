import assert from 'node:assert/strict';
import Module from 'node:module';
import test from 'node:test';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';

const rnw = require('react-native-web');

function withReactNativeWeb<T>(fn: () => T): T {
  const mod = Module as unknown as {
    _load: (request: string, parent: unknown, isMain: boolean) => unknown;
  };
  const originalLoad = mod._load;
  mod._load = function patchedLoad(request: string, parent: unknown, isMain: boolean) {
    if (request === 'react-native') return rnw;
    return originalLoad.call(this, request, parent, isMain);
  };
  try {
    return fn();
  } finally {
    mod._load = originalLoad;
  }
}

test('AreaComplaintsChart renderiza tarjeta nativa con barras proporcionales, porcentajes e indicador Alta/Crítica', () => {
  const AreaComplaintsChart = withReactNativeWeb(
    () => require('../src/components/area-complaints-chart').default as React.ComponentType<{
      byArea: Array<{ area: string; total: number; active: number; highOrCritical: number }> | undefined;
      totalComplaints: number | undefined;
    }>,
  );

  const html = withReactNativeWeb(() =>
    renderToStaticMarkup(
      React.createElement(AreaComplaintsChart, {
        byArea: [
          { area: 'Operaciones', total: 4, active: 3, highOrCritical: 2 },
          { area: 'Sin área / Histórico', total: 2, active: 1, highOrCritical: 0 },
        ],
        totalComplaints: 6,
      }),
    ),
  );

  assert.match(html, /Incidencias por Área \/ Departamento/);
  assert.match(html, /Operaciones/);
  assert.match(html, /Sin área \/ Histórico/);
  assert.match(html, /4 \(67%\)/);
  assert.match(html, /2 \(33%\)/);
  assert.match(html, /Activos: 3/);
  assert.match(html, /Activos: 1/);
  assert.match(html, /width:\s*100%/);
  assert.match(html, /width:\s*50%/);
  assert.match(html, /! 2 Alta\/Crítica/);
  assert.doesNotMatch(html, /! 0 Alta\/Crítica/);
});

test('AreaComplaintsChart maneja estado vacío y no disponible sin fallar', () => {
  const AreaComplaintsChart = withReactNativeWeb(
    () => require('../src/components/area-complaints-chart').default as React.ComponentType<{
      byArea: Array<{ area: string; total: number; active: number; highOrCritical: number }> | undefined;
      totalComplaints: number | undefined;
    }>,
  );

  const emptyHtml = withReactNativeWeb(() =>
    renderToStaticMarkup(React.createElement(AreaComplaintsChart, { byArea: [], totalComplaints: 0 })),
  );
  assert.match(emptyHtml, /Sin reportes registrados por área/);

  const unavailableHtml = withReactNativeWeb(() =>
    renderToStaticMarkup(React.createElement(AreaComplaintsChart, { byArea: undefined, totalComplaints: undefined })),
  );
  assert.match(unavailableHtml, /No disponible/);
});
