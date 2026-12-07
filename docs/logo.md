# Logotipo

## Idea

El símbolo es un cubo isométrico con un nodo de control en el vértice central. El cubo representa un producto y el nodo representa los parámetros que el cliente ajusta al configurarlo.

## Construcción

- Cuadrícula de 32x32 unidades con una base cuadrada de esquinas redondeadas (`rx` 7.5).
- Cubo: hexágono `M16 5 27 10.5v11L16 27 5 21.5v-11Z` (proyección 2:1), relleno con el color de fondo y con un trazo del mismo color de 1.5 unidades para redondear los vértices.
- Costuras en "Y" de 2.5 unidades (`M3 9.5 16 16 29 9.5M16 16v13`) en el color de la base, que dividen el cubo en tres caras sólidas.
- Nodo de control en (16, 16): anillo de radio 3.75 en el color de la base y centro de radio 1.75 en el color de fondo.
- Logotipo horizontal: símbolo seguido de "Productos paramétricos" dibujado como un solo trazo monolínea de 2 unidades (sin fuentes), en un `viewBox` de 280x32. Las letras usan las líneas y=8, 12, 20 y 24.

## Zona de respeto

Deja libre alrededor del logotipo, en los cuatro lados, 1/4 del lado del símbolo (S/4). En el logotipo horizontal, S es su alto.

## Tamaño mínimo

- Símbolo: 16 px de lado.
- Logotipo horizontal: 24 px de alto (el trazo del texto queda en 1.5 px).

## Qué archivo usar

| Caso                                | Archivo o componente                                                 |
| ----------------------------------- | -------------------------------------------------------------------- |
| Interfaz de la aplicación           | `LogoSymbol` y `LogoHorizontal` de `src/components/ui/Logo.tsx`      |
| Pestaña del navegador               | `src/app/icon.svg`                                                   |
| Icono de Apple (pantalla de inicio) | `src/app/apple-icon.png` (180x180)                                   |
| Documentos externos                 | `public/brand/logo-simbolo.svg` y `public/brand/logo-horizontal.svg` |

Los colores salen de `currentColor` (la base y las costuras) y del fondo del tema (las caras). Los archivos de `public/brand/` usan `var(--color-bg, #e9e9e6)` para verse bien fuera de la aplicación. El favicon tiene colores fijos y cambia con `prefers-color-scheme`.

## Usos correctos

- Sobre `--color-bg` o `--color-surface`, con el color heredado del tema.
- Con la proporción original y respetando la zona de respeto y el tamaño mínimo.

## Usos incorrectos

- Deformar o estirar el logotipo.
- Rotarlo, salvo la animación de hover del encabezado.
- Añadir sombras, degradados o colores fuera del tema.
- Cambiar el trazo de las letras por una tipografía.
- Ponerlo sobre fotos o fondos sin contraste.
- Añadir un nombre comercial.

## Pendiente

La aplicación todavía no tiene nombre comercial. Cuando el equipo lo confirme, habrá que actualizar el logotipo horizontal.
