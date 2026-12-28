local options = { html_math_method = 'mathml', wrap_text = 'none' }

function Math(math)
  local document = pandoc.Pandoc({ pandoc.Plain({ math }) })
  local html = pandoc.write(document, 'html5', options):gsub('%s+$', '')

  -- Carry the MathML through Markdown without parsing formula text as prose.
  local encoded = html:gsub('.', function(byte)
    return ('%02x'):format(byte:byte())
  end)
  return pandoc.RawInline('html', '<span data-rst-math="' .. encoded .. '"></span>')
end

local function inline_code(code)
  if not code.text:find('|', 1, true) then return end

  -- A pipe in inline code would otherwise split a Markdown table cell.
  local html = pandoc.write(pandoc.Pandoc({ pandoc.Plain({ code }) }), 'html5'):gsub('%s+$', '')
  local encoded = html:gsub('.', function(byte)
    return ('%02x'):format(byte:byte())
  end)
  return pandoc.RawInline('html', '<span data-rst-code="' .. encoded .. '"></span>')
end

function Table(table)
  return table:walk({
    Code = inline_code,
    Link = function(link)
      link.target = link.target:gsub('|', '%%7C')
      return link
    end,
  })
end
