local standard_schemes = { file = true, http = true, https = true }
local destinations = pandoc.json.decode(os.getenv('RAGEOFMAGES_LINK_ROUTES') or '{}')
local chapters = pandoc.json.decode(os.getenv('RAGEOFMAGES_LINK_CHAPTERS') or '[]')
local chapter, chapter_page = (os.getenv('RAGEOFMAGES_LINK_PAGE') or ''):match('^/([^/]+)(/.*)$')

local function chapter_link(target, prefix, path)
  local current_chapter, other_chapter
  for _, name in ipairs(chapters) do
    if name == chapter then
      current_chapter = name
    else
      other_chapter = name
    end
  end
  if not current_chapter then
    error('Chapter links require a page within a chapter: ' .. target, 0)
  end

  local page, suffix = path:match('^([^?#]*)(.*)$')
  local lower = page:lower()
  if page:find('\\', 1, true) or lower:find('%%2f') or lower:find('%%5c') then
    error('Invalid path separator in chapter link ' .. target, 0)
  end
  if page == '.' or page == '..' or page:match('^%.%.?/') then
    page = chapter_page .. page
  elseif page:sub(1, 1) ~= '/' or page:sub(1, 2) == '//' then
    error('Expected a chapter-root or relative path in link ' .. target, 0)
  end

  local segments = {}
  for segment in page:gmatch('[^/]+') do
    local decoded = segment:gsub('%%2[eE]', '.')
    if decoded == '..' then
      if #segments == 0 then
        error('Link escapes its chapter: ' .. target, 0)
      end
      table.remove(segments)
    elseif decoded ~= '.' then
      table.insert(segments, segment)
    end
  end

  local selected = prefix == '~' and current_chapter or other_chapter
  local route = '/' .. selected .. '/' .. table.concat(segments, '/')
  if #segments > 0 and (page:sub(-1) == '/' or page:gsub('%%2[eE]', '.'):match('/%.%.?$')) then
    route = route .. '/'
  end
  return route .. suffix
end

function Link(link)
  local prefix, chapter_path = link.target:match('^([~!]):(.*)$')
  if prefix then
    link.target = chapter_link(link.target, prefix, chapter_path)
    return link
  end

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
