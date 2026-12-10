from collections.abc import AsyncIterator

import httpx
from supabase import AsyncClient, create_async_client
from supabase.lib.client_options import AsyncClientOptions

from app.core.config import settings


async def get_authenticated_db(
    access_token: str,
) -> AsyncIterator[AsyncClient]:
    """
    Creates a request-specific Supabase client.

    The user's access token is forwarded to PostgREST,
    allowing PostgreSQL RLS policies to enforce permissions.
    """

    http_client = httpx.AsyncClient(
        timeout=httpx.Timeout(30.0),
    )

    options = AsyncClientOptions(
        headers={
            "Authorization": f"Bearer {access_token}",
        },
        httpx_client=http_client,
        auto_refresh_token=False,
        persist_session=False,
    )

    try:
        supabase = await create_async_client(
            supabase_url=settings.SUPABASE_URL,
            supabase_key=settings.SUPABASE_PUBLISHABLE_KEY.get_secret_value(),
            options=options,
        )

        yield supabase

    finally:
        await http_client.aclose()