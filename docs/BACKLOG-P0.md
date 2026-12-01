# Backlog P0 del prototipo de Pricing: estado

Responde al documento «Backlog del prototipo de Pricing · Prioridades para el Dev Lead» (24/11/2026). Cambios en la rama `claude/awesome-turing-x298wg`. Aún no están publicados en producción.

## P0

| ID | Estado | Qué cambió | Dónde | Prueba |
|---|---|---|---|---|
| P0-1 · Una sola fuente de comparables | Hecho | `TP.comparablesFor` es la única lista. De ella salen el conteo, la mediana, el rango P25–P75 y la brecha (`TP.diagnose`). La ficha, la tabla del Pricing Advisor, el Overview, Producto vs. producto y el Copiloto leen esa lista y ya no recalculan con otro umbral. La ficha numera las filas y muestra la fórmula: qué filas dan la mediana y cómo se calcula la brecha. En el Overview, «Productos comparables» cuenta los comparables usados en las fichas y aclara cuántos productos homologados hay. | `engine.js`, `core.js`, `modules.js` | `math.js`: mediana reproducible. `quick.js`: mediana a mano con las filas visibles de la ficha. |
| P0-2 · Copiloto alineado | Hecho | Nueva herramienta `ranking_brecha`: un ranking por brecha frente a la mediana de comparables, con la misma cifra de la ficha. `productos` y `resumen_categorias` devuelven la mediana, los comparables y la brecha mostrada. Sin banda del modelo, el Copiloto ya no responde «no hay productos por debajo». Lo mismo vale para las respuestas sin modelo de lenguaje. | `main.js` | `quick.js`: la cifra y el conteo del Copiloto coinciden con la ficha del mismo SKU. |
| P0-3 · Homologación por EAN, formato y unidad | Hecho | Orden: EAN → formato (barra, polvo, bebida lista, solución oral, tabletas, gomitas, tópico; líquido ≠ sólido) → medida o talla (colchones en m, cm o talla) → género. Si la cantidad difiere hasta 4 veces, el precio se normaliza por 100 ml, 100 g o unidad; más de 4 veces queda fuera. «Muy similar» exige que coincida al menos el 60 % de los atributos (3 de 5) y que ambos declaren la presentación. Se descarta un comparable con precio fuera de 0,4 a 2,5 veces la mediana de los candidatos. Los descartes se listan con su motivo. | `engine.js`, `ingest.js` y `scrape.js` (EAN desde Shopify, VTEX y JSON-LD) | `math.js`: barra frente a solución oral, tetrapak 325 ml frente a polvo 900 g, colchón Queen frente a 1,00 m, tenis de hombre frente a mujer, 900 g frente a 450 g, EAN, 2 de 5 atributos, New Balance $1,2 M frente a $168.000. |
| P0-4 · Excluir comparable y recalcular | Hecho | Botón «Excluir» en cada comparable de la ficha, con motivo obligatorio. La exclusión se guarda en la colección `excl`. El servidor pone usuario y fecha, exige el motivo y deja registro en auditoría. Todas las pantallas se recalculan. Desde «Descartados» se puede volver a incluir. Rol mínimo: analista (los invitados del análisis rápido son de solo lectura). | `index.js`, `live.js`, `main.js`, `modules.js` | `e2e.js`: excluir, mediana recalculada, registro con usuario y motivo; sin motivo, la API responde 400. |
| P0-5 · Redondeo y piso de margen | Hecho | `TP.roundUp` y `TP.roundSafe`: si el redondeo psicológico hacia abajo rompe el piso, sube al siguiente precio redondeado. Aplica al Pricing Advisor y al simulador de lanzamiento. | `engine.js`, `modules.js` | `math.js`: 490 escenarios, ninguno bajo el piso de 55 %. |
| P0-6 · Botón «Revisar» | Hecho | Abre la lista de productos por confirmar con sus atributos dudosos. «Ver atributos dudosos» abre la ficha del SKU con esos atributos marcados («por confirmar»). | `core.js` | Revisión visual. |
| P0-7 · Estados sin modelo en el Overview | Hecho | Sin banda en ninguna categoría: «Sin banda calculada» y el motivo. Los indicadores pasan a «bajo o sobre el rango de sus comparables». El llamado de prioridad ya no pide revisar bandas. La tabla muestra la mediana de comparables. | `core.js` | `ux.js`: pantallas «sin modelo» en 3 tamaños. |
| P0-8 · Motivo único de «sin modelo» | Hecho | `A.modelReason(m)` es el único texto. Lo usan la ficha, la lista, el Overview, la alerta y el Copiloto. | `core.js`, `modules.js`, `main.js` | Revisión visual. |
| P0-9 · Justificación obligatoria fuera del tope | Hecho | Por encima del tope, o bajo el piso de margen, el campo dice «obligatoria» y el botón se bloquea sin al menos 10 caracteres. El servidor también la exige (400 `justification_required`). | `modules.js`, `index.js` | `e2e.js`: botón deshabilitado y la API responde 400. |
| P0-10 · Precio promocional | Hecho | Por defecto, la mediana usa el **precio regular** (el tachado). Cada comparable muestra «precio regular» y, si aplica, «en promoción: $X». La ficha dice qué porcentaje de comparables está en promoción. `priceBasis: 'sale'` mantiene la opción de comparar el precio de venta. | `ingest.js`, `modules.js`, `core.js` | Revisión visual. |

## Pruebas de aceptación (sección final del backlog)

| # | Prueba | Estado |
|---|---|---|
| 1 | Una barra de proteína solo se compara con barras | Cubierta con casos sintéticos en `math.js`. Falta correrla sobre el catálogo real de Farmacias Pasteur. |
| 2 | La mediana se reproduce a mano con las filas visibles | Automatizada (`math.js` y `quick.js`). |
| 3 | El Copiloto y el Pricing Advisor dan la misma cifra | Automatizada (`quick.js`). |
| 4 | Ningún precio sugerido bajo el piso de margen | Automatizada (`math.js`). |
| 5 | Revisión manual de 50 recomendaciones (< 10 % cambia) | Manual: requiere correr los cuatro catálogos reales después del despliegue. |

## A · La banda de mercado sale de los comparables (corrección de raíz)

Antes, la banda de precio (y con ella «por debajo / por encima», la sugerencia y la brecha) dependía del modelo por atributos, que en los cuatro catálogos de prueba no validó (14–24 % fuera de muestra contra un mínimo de 50 %). Por eso las columnas Estimado y Brecha salían vacías.

Ahora:

- **Banda de mercado** = rango P25–P75 del precio regular, ajustado por unidad, de los comparables homologados de cada producto. Se calcula con **5 o más comparables** (`TP.MIN_BAND`); se usan hasta 10 por producto (`TP.COMP_LIMIT`).
- **Referencia** = mediana de esos comparables. Con 3 o 4 comparables se muestra como referencia, pero no hay banda ni sugerencia; el producto dice por qué (`bandWhy`).
- **Sugerencia:** subir si el precio queda bajo el P25, revisar si queda sobre el P75. El escenario va hacia la mediana, con el tope por ciclo y el piso de margen.
- **Modelo por atributos = segunda opinión.** Solo si valida: cambia la evidencia a «consistente» o «mixta», agrega su estimado a la ficha y explica qué atributos cobran prima (pestaña «Modelo por atributos»). Si no valida, la alerta es informativa y **no deja vacía ninguna pantalla**.
- **Confianza:** media con 5 a 7 comparables; alta con 8 o más y el modelo coincidiendo; baja si el modelo no coincide.
- Funciona igual en el Overview, el Pricing Advisor, Producto vs. producto, el simulador de lanzamiento y el Copiloto.
- **Pruebas:** `math.js` (banda sin modelo, modelo que no coincide, 4 comparables sin banda); `quick.js` (Copiloto = ficha, mediana a mano); `ux.js` (pantallas con el modelo forzado a abstenerse: los 40 productos tienen banda).

## Homologación general para cualquier tienda (ficha de presentación)

La comparación ya no depende de listas de palabras por rubro. Al clasificar cada producto, la IA llena una **ficha de presentación** con los mismos campos para cualquier tienda (`I.classifyBatch` → `cls.pres`):

| Campo | Qué es | Regla de comparación (`TP.similarity`) |
|---|---|---|
| `forma` | Qué es el producto («bolígrafo», «lápiz táctil», «proteína en polvo», «colchón», «tenis») | Formas distintas no se comparan. Si una forma contiene a la otra, sí se comparan («bolígrafo» y «bolígrafo de gel»). Los sinónimos se unifican por cuenta en un paso aparte (`I.canonForms` → `ws/formas`). |
| `parte` | Repuesto, recarga, accesorio, funda o pieza | Una parte nunca se compara con el producto completo. |
| `cont` | Contenido de una unidad (ml, l, g, kg, mg, cm, m, hojas, tabletas, cápsulas, porciones) | Líquido, sólido y longitud no se mezclan. Misma familia: precio por 100 ml, 100 g o metro, con hasta 5 veces de diferencia. |
| `pack` | Unidades por empaque | Precio por unidad, con hasta 24 veces de diferencia. Si un producto no trae cantidad, se toma como 1 unidad. |
| `medida` | Talla o medida que cambia el producto | Debe coincidir: numérica con 15 % de tolerancia (140x190, queen, 1,40 m) y texto igual (M, 42). |
| `genero` | Hombre, mujer, niño o unisex | Debe coincidir (unisex coincide con todos). |
| `marca` | Marca | Se guarda para revisión; la gama se controla por precio. |

Además, para cualquier tienda:

- **Gama de precio:** un comparable debe costar entre 1/3 y 3 veces el precio del producto (`TP.GAMA`). Si ninguno cumple, el producto queda sin banda y la ficha explica que no hay comparables de su gama. Ejemplo: un bolígrafo Lamy de $139.000 frente a bolígrafos de $1.000.
- **Respaldo por nombre:** los productos clasificados antes de la ficha usan reglas leídas del nombre (medidas, ml y g, «x 6 unidades», repuestos). El botón «Completar fichas de presentación» (administración de Tita, trabajo `present`) completa la ficha de un análisis ya hecho sin volver a leer las tiendas.
- La ficha del Pricing Advisor muestra la presentación de cada producto e indica si salió de la ficha o del nombre.
- **Pruebas** (`math.js`, con fichas de varios rubros):
  - lápiz táctil frente a bolígrafo;
  - mina frente a portaminas;
  - funda frente a celular;
  - calzado de hombre frente a mujer;
  - talla M frente a L;
  - pintura de 1 galón frente a un cuarto;
  - crema en ml frente a crema en g;
  - cuadernos x 5 frente a x 1;
  - pañales x 50 frente a x 30;
  - colchón Queen frente a 100x190.

  `quick.js`: las fichas llegan a la pantalla y los sinónimos se unifican. `e2e.js`: el trabajo `present` completa fichas faltantes.

## Lo que queda abierto

- **Decisión sobre el modelo por atributos (antes del 15/12).** Con A, el producto ya funciona como la segunda opción del backlog: la recomendación es la posición frente a comparables homologados y el modelo es una segunda opinión solo si valida. Queda para el Dev Lead aprobarlo y fechar el replanteamiento del modelo (después del 31/01).
- **Porción** como unidad de normalización: no se lee de forma confiable del nombre; hoy se normaliza por 100 ml, 100 g y unidades.
- **Histórico de promociones (P1-3):** no está en este alcance. El precio promocional se detecta por precio tachado, no por fecha de evento.
- El texto comercial que menciona la regresión no está en este repositorio.
