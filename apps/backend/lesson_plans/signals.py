from django.dispatch import Signal

# Enviado por `run_generation` quando o plano termina, em `COMPLETED` ou `FAILED`, com o
# argumento `lesson_plan`. Quem reage (ex.: `notifications`) se conecta aqui: assim
# `lesson_plans` não importa quem depende dele (architecture-web.md §3.4).
generation_finished = Signal()
