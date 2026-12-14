# Local prompt host

[Applications](../README.md) · [Asset Browser](../client/gallery/README.md)

The optional [model prompt relay](model-prompt/README.md) helps authors edit
parameters for the builder currently open in the Asset Browser. The independent
[world prompt relay](../../tools/world-prompt/README.md) translates text into the editable
vector map used by New World. Both use the same explicit operator installation
and a shared upload/deadline/rate limit. No translation endpoint builds, places,
or publishes geometry.

World generation starts at the [vector editor](../client/generation/README.md).
It runs locally with the installed builders and does not require this host,
a model provider, or a network request.
