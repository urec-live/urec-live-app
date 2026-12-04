Pod::Spec.new do |s|
  s.name = 'MattPocket'
  s.version = '1.0.0'
  s.summary = 'UREC workout audio and headset controls'
  s.author = 'UREC Live'
  s.license = 'MIT'
  s.homepage = 'https://github.com/urec-live'
  s.source = { :path => '.' }
  s.platform = :ios, '15.1'
  s.swift_version = '5.9'
  s.static_framework = true
  s.dependency 'ExpoModulesCore'
  s.source_files = '**/*.swift'
end
