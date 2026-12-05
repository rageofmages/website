local assets = os.getenv('RAGEOFMAGES_D2_ASSETS')
local flags = { '--sketch', '--pad=20', '--scale=0.75', '--dark-theme=200', '--stdout-format=svg', '-', '-' }
local diagram = 0

function CodeBlock(block)
  if block.classes[1] ~= 'd2' then
    return
  end

  diagram = diagram + 1
  local ok, svg = pcall(pandoc.pipe, 'd2', flags, block.text .. '\n')
  if not ok then
    error(('Could not render D2 diagram %d in %s. %s'):format(
      diagram, PANDOC_STATE.input_files[1], tostring(svg)), 0)
  end

  -- Name the SVG by its content so page edits always get a fresh asset URL.
  local name = pandoc.utils.sha1(svg) .. '.svg'
  local path = assets .. '/' .. name
  pandoc.system.with_temporary_directory(assets, 'render', function(directory)
    local temporary = directory .. '/' .. name
    local file = assert(io.open(temporary, 'wb'))
    local written, write_error = file:write(svg)
    local closed, close_error = file:close()
    assert(written, write_error)
    assert(closed, close_error)
    assert(os.rename(temporary, path))
  end)

  return pandoc.Para({ pandoc.Image(block.attributes.alt or '', path) })
end
