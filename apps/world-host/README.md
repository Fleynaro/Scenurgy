# Local model prompt host

[Applications](../README.md) · [Asset Browser](../client/gallery/README.md)

The optional [model prompt relay](model-prompt/README.md) helps authors edit
parameters for the builder currently open in the Asset Browser. It validates
and forwards bounded text requests to the operator's configured model. It
does not author, place, or generate worlds.

World generation starts at the [vector editor](../client/generation/README.md).
It runs locally with the installed builders and does not require this host,
a model provider, or a network request.
