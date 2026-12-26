local function inline_code(code)
  if not code.text:find('|', 1, true) then return end

  -- A pipe in inline code would otherwise split a Markdown table cell.
  local html = pandoc.write(pandoc.Pandoc({ pandoc.Plain({ code }) }), 'html5'):gsub('%s+$', '')
  local encoded = html:gsub('.', function(byte)
    return ('%02x'):format(byte:byte())
  end)
  return pandoc.RawInline('html', '<span data-rst-code="' .. encoded .. '"></span>')
end

local function cell(value)
  if type(value) == 'string' then
    return { pandoc.Plain({ pandoc.Str(value) }) }
  end

  -- Reject explicit markup before parsing, since RST directives can read files.
  if ('\n' .. value.rst .. '\n'):find('[\r\n]%s*%.%.%s') then
    error('Expected inline RST in a YAML table cell, without directives or definitions', 0)
  end
  local blocks = pandoc.read(value.rst, 'rst').blocks
  if #blocks ~= 1 or (blocks[1].t ~= 'Para' and blocks[1].t ~= 'Plain') then
    error('Expected a single paragraph of inline RST in a YAML table cell', 0)
  end

  return { pandoc.Plain(blocks[1].content):walk({
    Code = inline_code,
    Link = function(link)
      link.target = link.target:gsub('|', '%%7C')
      return link
    end,
  }) }
end

function Reader(sources)
  local data = pandoc.json.decode(tostring(sources))
  local headers, alignments, widths, rows = {}, {}, {}, {}
  for i, label in ipairs(data.header) do
    headers[i], alignments[i], widths[i] = cell(label), pandoc.AlignDefault, 0
  end
  for i, row in ipairs(data.rows) do
    rows[i] = {}
    for j, value in ipairs(row) do
      rows[i][j] = cell(value)
    end
  end
  local table = pandoc.SimpleTable({}, alignments, widths, headers, rows)
  return pandoc.Pandoc({ pandoc.utils.from_simple_table(table) })
end
