import React, { useState } from 'react'
import TemplatePreview from '../../components/FloorPlanTemplates/TemplatePreview'
import TemplateTabs from '../../components/FloorPlanTemplates/TemplateTabs'
import Pagination, { PageSizeSelect } from '../../components/FloorPlanTemplates/Pagination'
import TemplateSearch, { filterTemplates } from '../../components/FloorPlanTemplates/TemplateSearch'
import PageFrame from '../../components/PageFrame'
import { CARD_GRID_GAP, PAGE_SIZE_OPTIONS, pageLayoutFor } from '../../components/FloorPlanTemplates/pageLayout'

export default function FloorPlanTemplatesIndex({ my_templates }) {
  const [perPage, setPerPage] = useState(12)
  const [page, setPage] = useState(1)
  const [query, setQuery] = useState('')
  const matchedTemplates = filterTemplates(my_templates, query)

  const pageCount = Math.max(1, Math.ceil(matchedTemplates.length / perPage))
  const currentPage = Math.min(page, pageCount)
  const visibleTemplates = matchedTemplates.slice((currentPage - 1) * perPage, currentPage * perPage)
  const layout = pageLayoutFor(perPage)

  return (
      <PageFrame
        title="テンプレート"
        description="作成したテンプレートを管理します"
        tabs={<TemplateTabs active="mine" />}
        count={matchedTemplates.length}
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
              id="my-templates-per-page"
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
                  className={`bg-white rounded-lg shadow hover:shadow-lg transition ${layout.padding} border-l-4 border-blue-600`}
                >
                  <TemplatePreview url={template.preview_image_url} name={template.name} heightClass={layout.previewHeight} />
                  <h3 className="text-base font-semibold text-gray-900 mb-1 truncate">{template.name}</h3>
                  <p className="text-gray-600 text-xs mb-2 line-clamp-2">{template.description || '説明なし'}</p>
                  <div className="flex items-center justify-between text-xs text-gray-500 mb-3">
                    <span>使用回数: {template.usage_count}</span>
                    <span className={`px-2 py-0.5 rounded text-white text-xs font-medium ${
                      template.is_public ? 'bg-green-600' : 'bg-gray-600'
                    }`}>
                      {template.is_public ? '公開' : 'プライベート'}
                    </span>
                  </div>
                  <div className="flex gap-1">
                    <a
                      href={`/floor_plan_templates/${template.id}`}
                      className="flex-1 text-center px-2 py-1.5 bg-blue-600 text-white rounded hover:bg-blue-700 transition text-xs"
                    >
                      詳細
                    </a>
                    <a
                      href={`/floor_plan_templates/${template.id}/details`}
                      className="flex-1 text-center px-2 py-1.5 bg-gray-600 text-white rounded hover:bg-gray-700 transition text-xs"
                    >
                      公開設定
                    </a>
                    <a
                      href={`/floor_plan_templates/${template.id}/edit`}
                      className="flex-1 text-center px-2 py-1.5 bg-yellow-600 text-white rounded hover:bg-yellow-700 transition text-xs"
                    >
                      編集
                    </a>
                    <form
                      action={`/floor_plan_templates/${template.id}`}
                      method="DELETE"
                      onSubmit={(e) => {
                        if (!confirm('このテンプレートを削除してもよろしいですか？')) {
                          e.preventDefault()
                        }
                      }}
                      className="flex-1"
                    >
                      <button
                        type="submit"
                        className="w-full px-2 py-1.5 bg-red-600 text-white rounded hover:bg-red-700 transition text-xs"
                      >
                        削除
                      </button>
                    </form>
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <p className="text-gray-500">
              {query ? '検索に一致するテンプレートがありません' : 'テンプレートはまだ作成されていません'}
            </p>
          )}
        </section>

        <Pagination page={currentPage} pageCount={pageCount} onChange={setPage} />

        <div className="flex justify-center">
          <a
            href="/floor_plan_templates/new"
            className="px-6 py-3 bg-green-600 text-white rounded-lg hover:bg-green-700 transition font-semibold"
          >
            新規テンプレート作成
          </a>
        </div>
      </PageFrame>
    )
  }
