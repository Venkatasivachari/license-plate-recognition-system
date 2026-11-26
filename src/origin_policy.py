def is_allowed_origin(origin: str | None, allowed_origins: set[str]) -> bool:
    if not origin:
        return True
    return origin.strip().rstrip("/") in allowed_origins
