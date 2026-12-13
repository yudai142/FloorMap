import React, { useState } from 'react'
import TemplatePreview from '../../components/FloorPlanTemplates/TemplatePreview'
import FavoriteButton from '../../components/FloorPlanTemplates/FavoriteButton'
import TemplateTabs from '../../components/FloorPlanTemplates/TemplateTabs'
import Pagination, { PageSizeSelect } from '../../components/FloorPlanTemplates/Pagination'
import TemplateSearch, { filterTemplates } from '../../components/FloorPlanTemplates/TemplateSearch'
import PageFrame from '../../components/PageFrame'
import { CARD_GRID_GAP, PAGE_SIZE_OPTIONS, pageLayoutFor } from '../../components/FloorPlanTemplates/pageLayout'

export default function FloorPlanTemplatesPublicIndex({ public_templates, favorites_only = false }) {
  const [favoriteIds, setFavoriteIds] = useState(
    () => new Set(public_templates.filter((template) => template.favorited).map((template) => template.id))
  )
  const [perPage, setPerPage] = useState(12)
  const [page, setPage] = useState(1)
  const [query, setQuery] = useState('')

  const handleFavoriteChange = (templateId, favorited) => {
    setFavoriteIds((prev) => {
      const next = new Set(prev)
      if (favorited) {
        next.add(templateId)
      } else {
        next.delete(templateId)
      }
      return next
    })
  }

  const favoriteFiltered = favorites_only
    ? public_templates.filter((template) => favoriteIds.has(template.id))
    : public_templates

  const filteredTemplates = filterTemplates(favoriteFiltered, query)

  const pageCount = Math.max(1, Math.ceil(filteredTemplates.length / perPage))
  const currentPage = Math.min(page, pageCount)
  const visibleTemplates = filteredTemplates.slice((currentPage - 1) * perPage, currentPage * perPage)
  const layout = pageLayoutFor(perPage)

  return (
      <PageFrame
        title="テンプレート"
        description={favorites_only ? 'お気に入りに登録したテンプレートです' : '公開されているテンプレートを探せます'}
        tabs={<TemplateTabs active={favorites_only ? 'favorites' : 'public'} />}
        count={filteredTemplates.length}
        toolbar={
          <>
            <div className="min-w-[240px] flex-1">
              <TemplateSearch
                value={query}
                onChange={(value) => {
                  setQuery(value)
                  setPage(1)
                }}
              />
            </div>
            <PageSizeSelect
              id="public-templates-per-page"
              value={perPage}
              options={PAGE_SIZE_OPTIONS}
              onChange={(count) => {
                setPerPage(count)
                setPage(1)
              }}
            />
          </>
        }
      >
        <section>
          {visibleTemplates.length > 0 ? (
            <div className={`grid ${layout.gridClass} ${CARD_GRID_GAP}`}>
              {visibleTemplates.map((template) => (
                <div
                  key={template.id}
                  className={`bg-white rounded-lg shadow hover:shadow-lg transition ${layout.padding} border-l-4 border-green-600`}
                >
                  <TemplatePreview url={template.preview_image_url} name={template.name} heightClass={layout.previewHeight} />
                  <h3 className="text-base font-semibold text-gray-900 mb-1 truncate">{template.name}</h3>
                  <p className="text-gray-600 text-xs mb-1 line-clamp-2">{template.description || '説明なし'}</p>
                  <p className="text-gray-500 text-xs mb-2">作成者: {template.user.username}</p>
                  <div className="mb-2">
                    <FavoriteButton
                      templateId={template.id}
                      initialFavorited={template.favorited}
                      onChange={handleFavoriteChange}
                    />
                  </div>
                  <div className="flex items-center justify-between text-xs text-gray-500 mb-2">
                    <span>使用回数: {template.usage_count}</span>
                  </div>
                  <a
                    href={`/floor_plan_templates/${template.id}`}
                    className="w-full text-center px-2 py-1.5 bg-blue-600 text-white rounded hover:bg-blue-700 transition text-xs block"
                  >
                    このテンプレートを使用
                  </a>
                </div>
              ))}
            </div>
          ) : (
            <p className="text-gray-500">
              {query
                ? '検索に一致するテンプレートがありません'
                : favorites_only
                  ? 'お気に入りのテンプレートはありません'
                  : '公開テンプレートはありません'}
            </p>
          )}
        </section>

        <Pagination page={currentPage} pageCount={pageCount} onChange={setPage} />
      </PageFrame>
    )
  }
