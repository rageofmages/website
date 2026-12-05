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
