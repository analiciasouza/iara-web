from django.conf import settings
from django.db import connections
from django.db.utils import OperationalError
from redis import Redis
from redis.exceptions import RedisError


def check_database() -> bool:
    try:
        connections["default"].cursor()
    except OperationalError:
        return False
    return True


def check_redis() -> bool:
    try:
        client = Redis.from_url(settings.REDIS_URL, socket_connect_timeout=1)
        return bool(client.ping())
    except RedisError:
        return False


def check_health() -> dict:
    checks = {"database": check_database(), "redis": check_redis()}
    return {"status": "ok" if all(checks.values()) else "unavailable", "checks": checks}
