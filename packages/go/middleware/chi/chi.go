package chi

import (
	"net/http"

	blasto "github.com/blastoinc/sdks/packages/go"
)

func Middleware(c *blasto.Client) func(http.Handler) http.Handler { return blasto.HTTPMiddleware(c) }
