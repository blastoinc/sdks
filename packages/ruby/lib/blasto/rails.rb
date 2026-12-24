module Blasto
  module Rails
    class Railtie < ::Rails::Railtie
      initializer "blasto.middleware" do |app|
        app.middleware.use Blasto::RackMiddleware
      end
    end
  end
end
