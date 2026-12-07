import { Link, useRouterState } from "@tanstack/react-router"

import { Button } from "@/components/ui/button"
import {
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyTitle,
} from "@/components/ui/empty"
import { useI18n } from "@/lib/use-i18n"

export function NotFoundPage() {
  const { t } = useI18n()
  const pathname = useRouterState({
    select: (state) => state.location.pathname,
  })
  return (
    <Empty>
      <EmptyHeader>
        <EmptyTitle>{t("app.notFoundTitle")}</EmptyTitle>
        <EmptyDescription>
          {t("app.notFoundBody", { path: pathname })}
        </EmptyDescription>
      </EmptyHeader>
      <Button render={<Link to="/" />}>{t("app.backHome")}</Button>
    </Empty>
  )
}
