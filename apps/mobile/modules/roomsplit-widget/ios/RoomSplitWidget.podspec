Pod::Spec.new do |s|
  s.name           = 'RoomSplitWidget'
  s.version        = '1.0.0'
  s.summary        = 'Siri / Shortcuts quick add for RoomSplit AI'
  s.description    = 'Stores the session the Siri intent needs and exposes the Add expense App Intent.'
  s.author         = 'RoomSplit'
  s.homepage       = 'https://example.invalid'
  s.platforms      = { :ios => '16.0' }
  s.source         = { git: '' }
  s.static_framework = true
  s.dependency 'ExpoModulesCore'
  s.source_files = '*.swift'
end
