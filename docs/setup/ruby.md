# Ruby, Rails and Sinatra

[Setup and privacy](part2-index.md) · [Gem](../../packages/ruby/)

## 1. Load the gem

Use Ruby 3.0 or later. Add the checkout to the application's Gemfile, then run `bundle install`.
The core uses `net/http` and `json`. Rack, Sinatra and Rails are supplied by their hosts.

~~~ruby
gem "blasto-sdk", path: "../sdks/packages/ruby"
~~~

For direct development you can also start Ruby with `-I../sdks/packages/ruby/lib`.
Keep the following setup in one startup file, using your runtime environment.

~~~ruby
require "blasto-sdk"

Blasto.configure do |config|
  config.endpoint = ENV["BLASTO_CORE_URL"]
  config.intake_token = ENV["BLASTO_INTAKE_KEY"]
  config.timeout = 2
end
client = Blasto.client
client.capture_error("Preview failed", context: { step: "render" })
client.submit_bug(title: "Blank preview", description: "Open a draft")
client.submit_feature_request(title: "Preview", description: "Add zoom")
~~~

Direct submissions wait for the status up to the configured seconds and return false on failure.
Use `client.report_error(error)` for background reporting. The bounded worker pool can drop a report under load.
For separate instances use `Blasto::Client.new(Blasto::Configuration.new(endpoint: url, intake_token: token))`.

## 2. Pick one middleware registration

### Rails

Load the gem after `rails/all` so `Blasto::Rails::Railtie` can register `Blasto::RackMiddleware`.
If your app loaded the gem earlier, explicitly `require "blasto/rails"` after Rails loads and before initialization.
Place only the configuration block in `config/initializers/blasto.rb`.
Verify with `bin/rails middleware` that the middleware appears once.

### Rack

After configuring the client, put `use Blasto::RackMiddleware, Blasto.client` before `run MyApp` in `config.ru`.
The middleware returns the existing Rack response, reports server errors and re-raises application exceptions.
It does not send the Rack environment.

### Sinatra

~~~ruby
require "sinatra/base"
require "blasto/sinatra"
require_relative "intake_config"

class MyApp < Sinatra::Base
  use Blasto::Sinatra::Middleware, Blasto.client

  get("/preview") { "ready" }
end
~~~

Here `intake_config.rb` contains the `Blasto.configure` block above. For classic Sinatra use the same
`use` statement before the first route. A handled 503 is reported even when Sinatra renders its own error page.

## 3. Verify

From `packages/ruby` run `ruby -Ilib test/client_test.rb` with Minitest available.
If your Ruby distribution packages Minitest separately, install the Gemfile's test group first.
You can provide `config.transport = ->(uri, headers, json) { 202 }` in a test.
Try returning 500 or raising an exception and verify the original app response is preserved.
A nil or rejected token disables new deliveries. Never inspect request headers in production logs.
