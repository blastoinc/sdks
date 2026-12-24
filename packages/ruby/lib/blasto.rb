require "net/http"
require "json"
require_relative "blasto/redactor"

module Blasto
  class Configuration
    attr_accessor :endpoint, :timeout, :transport
    attr_reader :intake_token

    def initialize(endpoint: nil, intake_token: nil, timeout: 2, transport: nil)
      @endpoint, @timeout, @transport = endpoint, timeout, transport
      self.intake_token = intake_token
    end

    def intake_token=(value)
      @intake_token = nil
      @intake_token = value.dup.freeze if value.is_a?(String) && value.match?(%r{\A(?!sk-|ghp_|akia|xai-)[a-z0-9._~+/=-]+\z}i)
    end

    def inspect
      "#<Blasto::Configuration>"
    end
  end

  class Client
    def initialize(config)
      @config = config
      @slots = SizedQueue.new(8)
    end

    def capture_error(error, context: {})
      dispatch("telemetry") { { message: error.to_s, context: context } }
    end

    def report_error(error)
      dispatch("telemetry", wait: false) { { message: error.to_s } }
    end

    def submit_bug(title:, description:, context: {})
      dispatch("bugs") { { title: title, description: description, context: context } }
    end

    def submit_feature_request(title:, description:, context: {})
      dispatch("feature-requests") { { title: title, description: description, context: context } }
    end

    private

    def dispatch(path, wait: true)
      return false unless @config.intake_token
      timeout = Float(@config.timeout)
      return false unless timeout.finite? && timeout.positive?
      @slots.push(true, true)
      worker = Thread.new do
        Thread.current.report_on_exception = false
        uri = URI(@config.endpoint.sub(%r{/+\z}, "") + "/api/intake/" + path)
        next false unless uri.is_a?(URI::HTTP) && !uri.userinfo && !uri.query && !uri.fragment
        headers = { "Authorization" => "Bearer #{@config.intake_token}", "Content-Type" => "application/json" }
        body = JSON.generate(Redactor.redact_value(yield))
        status = if @config.transport
                   @config.transport.call(uri, headers, body)
                 else
                   connection = Net::HTTP.new(uri.host, uri.port)
                   connection.use_ssl = uri.scheme == "https"
                   connection.open_timeout = connection.read_timeout = connection.write_timeout = timeout
                   connection.post(uri.request_uri, body, headers).code
                 end
        (200..299).cover?(status.to_i)
      rescue StandardError, SystemStackError
        false
      ensure
        @slots.pop
      end
      return true unless wait
      return worker.value if worker.join(timeout)
      worker.kill
      false
    rescue StandardError
      false
    end
  end

  def self.configure
    config = Configuration.new
    yield config
    @client = Client.new(config)
  rescue StandardError
    nil
  end

  def self.client
    @client
  end
end

require_relative "blasto/middleware"
require_relative "blasto/rails" if defined?(::Rails::Railtie)
