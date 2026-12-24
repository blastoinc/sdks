require "minitest/autorun"
require "blasto/sinatra"
require "blasto-sdk"

class ClientTest < Minitest::Test
  def setup
    @events = []
    @config = Blasto::Configuration.new(endpoint: "https://tenant/", intake_token: "intake",
      transport: ->(uri, headers, body) { @events << [uri.path, headers, body]; 202 })
    @client = Blasto::Client.new(@config)
  end

  def test_contracts
    assert @client.capture_error("leak@test.org", context: { list: [{ password: "leak" }] })
    assert @client.submit_bug(title: "x", description: "Bearer leak")
    assert @client.submit_feature_request(title: "ghp_leak", description: "ok")
    assert_equal %w[telemetry bugs feature-requests].map { |path| "/api/intake/#{path}" }, @events.map(&:first)
    @events.each do |_, headers, body|
      assert_equal "Bearer intake", headers["Authorization"]
      refute_includes body, "leak"
      assert_includes body, "[REDACTED]"
      assert JSON.parse(body)
    end
  end

  def test_masks
    ["123-45-6789", "4111 1111 1111 1111", "eyJab.fa.ke", "AKIAEXAMPLE", "sk-example"].each do |v|
      assert_equal "[REDACTED]", Blasto::Redactor.redact_string(v)
    end
    "password|passwd|secret|token|api_key|apikey|authorization|cookie|set-cookie|credit_card|ssn".split("|").each do |k|
      assert_equal "[REDACTED]", Blasto::Redactor.redact_headers(k => "bad")[k]
    end
  end

  def test_fail_open
    @config.timeout = 0.03
    [->(*) { raise "offline" }, ->(*) { sleep 1 }, ->(*) { 400 }, ->(*) { 503 }].each do |transport|
      @config.transport = transport
      refute @client.capture_error("x")
    end
    refute @client.capture_error("x", context: Object.new)
  end

  def test_invalid_reconfiguration_disables_sending
    @config.intake_token = "xai-invalid"
    refute @client.capture_error("ignored")
    assert_empty @events
  end

  def test_frameworks
    [Blasto::RackMiddleware, Blasto::Sinatra::Middleware].each do |klass|
      response = [503, {}, []]
      assert_same response, klass.new(->(_) { response }, @client).call({})
      assert_raises(ArgumentError) { klass.new(->(_) { raise ArgumentError }, @client).call({}) }
    end
    100.times { break if @events.size == 4; sleep 0.005 }
    assert_equal 4, @events.size
  end
end
