#!/usr/bin/env python3
"""AWS en un espacio de kywai cloud: instalar su programa e iniciar sesión sin navegador ni administrador.

  python3 /app/build/nube/kywai-aws.py instalar          deja AWS CLI 2 en ~/.local/bin/aws
  python3 /app/build/nube/kywai-aws.py entrar [región]   da el enlace para que entre el usuario
  python3 /app/build/nube/kywai-aws.py codigo [CÓDIGO]   termina con el código que AWS le da al usuario; sin él, lo lee
                                                         de $AWS_LOGIN_CODE (lo que escribió en el cuadro seguro)

Lo usan los agentes (src/shared/cloudMissingProgram.ts). Es un programa y no comandos sueltos porque el enlace y el código
llegan en dos mensajes distintos: aws se queda esperando entre medias, como mucho 30 minutos. Solo hace estas tres cosas.
"""
import os
import platform
import re
import shutil
import signal
import subprocess
import sys
import tempfile
import time
import urllib.request
import zipfile

CASA = os.path.expanduser('~')
AWS = os.path.join(CASA, '.local', 'bin', 'aws')
CARPETA = os.path.join(CASA, '.cache', 'aws-login')
FIFO, SALIDA, REGION, PID = (os.path.join(CARPETA, n) for n in ('codigo', 'salida', 'region', 'pid'))
ESPERA = '1800'


def fallo(texto):
    print(texto, file=sys.stderr)
    sys.exit(1)


def leer(ruta):
    try:
        with open(ruta, encoding='utf-8', errors='replace') as f:
            return f.read()
    except OSError:
        return ''


def instalado():
    try:
        return subprocess.run([AWS, '--version'], capture_output=True, timeout=60).returncode == 0
    except (OSError, subprocess.TimeoutExpired):
        return False


def cerrar():
    """Cierra el inicio de sesión a medias, si lo hay, y borra su carpeta."""
    try:
        pid = int(leer(PID))
        # El número puede ser ya de otro programa: solo se cierra si sigue siendo el nuestro.
        if AWS.encode() in open(f'/proc/{pid}/cmdline', 'rb').read().split(b'\0'):
            os.killpg(pid, signal.SIGTERM)
    except (ValueError, OSError):
        pass
    shutil.rmtree(CARPETA, ignore_errors=True)


def enviar(texto):
    """Se lo da a aws. Sin esperar: si ya no está al otro lado, falla al momento (False)."""
    try:
        f = os.open(FIFO, os.O_WRONLY | os.O_NONBLOCK)
    except OSError:
        return False
    try:
        os.write(f, texto.encode())
    finally:
        os.close(f)
    return True


def instalar():
    if not instalado():
        # Una copia a medias hace que el instalador diga «ya está» y no la repare.
        shutil.rmtree(os.path.join(CASA, '.local', 'aws-cli'), ignore_errors=True)
        # Descarga oficial de Amazon. En una carpeta temporal: abierta ocupa unos 300 MB y no debe caer en el proyecto.
        with tempfile.TemporaryDirectory(prefix='kywai-aws-') as tmp:
            zip_ = os.path.join(tmp, 'aws.zip')
            url = f'https://awscli.amazonaws.com/awscli-exe-linux-{platform.machine()}.zip'
            with urllib.request.urlopen(url, timeout=60) as r, open(zip_, 'wb') as f:
                shutil.copyfileobj(r, f)
            with zipfile.ZipFile(zip_) as z:
                for i in z.infolist():
                    ruta = z.extract(i, tmp)
                    # zipfile pierde el permiso de ejecución y el instalador falla con «Permission denied».
                    if not i.is_dir() and i.external_attr >> 16 & 0o100:
                        os.chmod(ruta, 0o755)
            r = subprocess.run([os.path.join(tmp, 'aws', 'install'), '--update', '-i', os.path.join(CASA, '.local', 'aws-cli'),
                                '-b', os.path.dirname(AWS)], capture_output=True, text=True)
        if r.returncode or not instalado():
            fallo('No se pudo instalar AWS CLI:\n' + r.stdout + r.stderr)
    print(f'AWS CLI está en {AWS}')


def entrar(region):
    if not re.fullmatch(r'[a-z]{2}(-[a-z]+)+-\d', region):
        fallo(f'«{region}» no es una región de AWS (por ejemplo us-east-1)')
    if not instalado():
        fallo('Falta AWS CLI: usa antes «instalar»')
    os.umask(0o077)
    cerrar()
    os.makedirs(CARPETA)
    os.mkfifo(FIFO)
    with open(REGION, 'w') as f:
        f.write(region)
    # O_RDWR: abrirlo solo para leer se quedaría parado hasta que alguien escriba. Sesión propia: sigue vivo al acabar esto.
    entrada = os.open(FIFO, os.O_RDWR)
    with open(SALIDA, 'w') as salida:
        p = subprocess.Popen(['timeout', ESPERA, AWS, 'login', '--remote', '--region', region], stdin=entrada, stdout=salida,
                             stderr=subprocess.STDOUT, start_new_session=True)
    os.close(entrada)
    with open(PID, 'w') as f:
        f.write(str(p.pid))
    for _ in range(60):
        texto = leer(SALIDA)
        if re.search(r'https://\S+\s', texto):
            print(texto + f'\n\n(Vale {int(ESPERA) // 60} minutos. Falta el código que AWS le da al usuario.)')
            return
        if p.poll() is not None:
            break
        time.sleep(0.5)
    texto = leer(SALIDA)
    cerrar()
    fallo('AWS no dio el enlace:\n' + texto)


def codigo(valor):
    if not re.fullmatch(r'[A-Za-z0-9+/=_.:~-]{1,4000}', valor):
        fallo('Falta el código o no tiene la forma de un código de AWS: pide al usuario que lo copie entero')
    antes = len(leer(SALIDA))
    region = leer(REGION) or 'us-east-1'
    if not enviar(valor + '\n'):
        cerrar()
        fallo('Ese inicio de sesión ya no está abierto: usa «entrar» otra vez y da el enlace nuevo')
    cambio = False
    for _ in range(120):
        time.sleep(0.5)
        if not enviar(''):
            break  # aws terminó
        if not cambio and 'Do you want to overwrite' in leer(SALIDA)[antes:]:
            # Ya había una sesión y el usuario acaba de entrar con otra: se queda la nueva.
            cambio = enviar('y\n')
    texto = leer(SALIDA)[antes:]
    cerrar()
    # Solo vale lo que diga aws: con una sesión anterior, «sts» responde aunque esta haya fallado, y sería otra cuenta.
    if 'Updated profile' not in texto:
        fallo('No se pudo iniciar sesión. Usa «entrar» otra vez y da el enlace nuevo.\n' + texto)
    r = subprocess.run([AWS, 'sts', 'get-caller-identity', '--region', region], capture_output=True, text=True)
    if r.returncode:
        fallo('AWS aceptó el código, pero la sesión no responde:\n' + r.stderr)
    print('Sesión de AWS iniciada\n' + r.stdout)


def main(a):
    if a == ['instalar']:
        instalar()
    elif a[:1] == ['entrar'] and len(a) <= 2:
        entrar(a[1] if len(a) == 2 else 'us-east-1')
    elif a[:1] == ['codigo'] and len(a) <= 2:
        codigo((a[1] if len(a) == 2 else os.environ.get('AWS_LOGIN_CODE', '')).strip())
    else:
        fallo(__doc__)


if __name__ == '__main__':
    main(sys.argv[1:])
