local standard_schemes = { file = true, http = true, https = true }
local destinations = pandoc.json.decode(os.getenv('RAGEOFMAGES_LINK_ROUTES') or '{}')

function Link(link)
  local scheme, path = link.target:match('^([%a][%w+.-]*):(.*)$')
  if not scheme then
    return
  end

  local rooted = path:sub(1, 1) == '/' and path:sub(1, 2) ~= '//'
  local destination = destinations[scheme:lower()]
  if not destination then
    -- Reserve scheme:/path for site links while allowing ordinary URL schemes.
    if rooted and not standard_schemes[scheme:lower()] then
      error('Unknown site prefix in link ' .. link.target, 0)
    end
    return
  end

  if not rooted or path:find('\\', 1, true) then
    error('Expected an absolute site path in link ' .. link.target, 0)
  end

  local page, suffix = path:match('^([^?#]*)(.*)$')
  -- Browsers resolve both literal and percent-encoded dot segments.
  for segment in page:gmatch('[^/]+') do
    local decoded = segment:gsub('%%2[eE]', '.')
    if decoded == '.' or decoded == '..' then
      error('Dot segments are not allowed in site link ' .. link.target, 0)
    end
  end

  -- Match whole path segments so a game prefix cannot match an unrelated directory name.
  for _, rule in ipairs(destination.rules) do
    local source, published = rule[1], rule[2]
    if page == source or page:sub(1, #source + 1) == source .. '/' then
      link.target = destination.origin .. published .. page:sub(#source + 1) .. suffix
      return link
    end
  end
  error('No route for link ' .. link.target, 0)
end
