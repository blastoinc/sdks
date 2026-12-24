module Blasto
  class RackMiddleware
    def initialize(app, client = nil)
      @app, @client = app, client
    end

    def call(env)
      response = @app.call(env)
      report("HTTP #{response.first}") if (500..599).cover?(response.first)
      response
    rescue StandardError => error
      report(error)
      raise
    end

    private

    def report(error)
      client = @client || Blasto.client
      client.respond_to?(:report_error) ? client.report_error(error) : client&.capture_error(error)
    rescue StandardError
      nil
    end
  end

  module Sinatra
    class Middleware < RackMiddleware
    end
  end
end
