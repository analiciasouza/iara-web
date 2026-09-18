from celery import shared_task


@shared_task
def ping() -> str:
    """Task trivial só para provar que o worker está consumindo a fila `default`."""
    return "pong"
