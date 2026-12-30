# Imágenes del espacio 2D

- `escenas/<mesa|aldea|tren>/{fondo,puesto,entregas,percha}.webp`: ilustraciones de las escenas Mesa, Aldea y Tren
  (fondo 2400×1360 opaco; puesto y entregas 640×480 y percha 512×200, transparentes; pies del agente al 82 % del puesto).
  Si falta alguna, se dibuja con código (`space2d/SceneDecor.tsx`). La ventana del puesto del Tren es transparente (el
  paisaje pasa por detrás).

La escena «Tema» se dibuja con código (`space2d/Backdrop2D.tsx`). Si se quiere una ilustración, se pone en
`<tema>/{fondo,fondo-noche,delante,plataforma,percha}.webp`, donde `<tema>` es `oficina`, `sede` o `ciudad-<color>`.
