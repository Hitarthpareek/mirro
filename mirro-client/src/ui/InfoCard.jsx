import { Button, Card } from "@heroui/react";

/**
 * InfoCard: a card with an optional image, a title, a description, content and action buttons.
 *
 * Copy:  this file only
 * Needs: @heroui/react, @heroui/styles, Tailwind v4
 *
 * <InfoCard title="Quarterly review" description="Due on 15/12/2026" actions={[{ label: "Start review", primary: true, onPress: start }, { label: "Later" }]}>
 *   Share your goals for next quarter.
 * </InfoCard>
 * <InfoCard image="/office.jpg" imageAlt="The Leeds office" title="Leeds office" description="12 people" />
 * <InfoCard image="/team.jpg" imagePlacement="inset" title="Design team" actions={<Button size="sm">Open</Button>} />
 *
 * image: a URL. imageAlt describes it (leave it empty only when the picture is decoration).
 * imagePlacement: "cover" (edge to edge at the top, default) or "inset" (inside the padding, rounded).
 * actions: buttons as { label, primary?, onPress? }[], or your own elements.
 * Any other prop goes to HeroUI's Card (variant, className…).
 */
export function InfoCard({ image, imageAlt = "", imagePlacement = "cover", title, description, children, actions, ...props }) {
  const imageClass =
    imagePlacement === "inset"
      ? "aspect-video w-full rounded-2xl object-cover"
      : // edge to edge: undo the card's 16px padding, keep its top corners round
        "-mx-4 -mt-4 aspect-video w-[calc(100%+2rem)] max-w-none rounded-t-[min(32px,var(--radius-3xl))] object-cover";
  return (
    <Card {...props}>
      {image && <img src={image} alt={imageAlt} className={imageClass} />}
      {(title || description) && (
        <Card.Header>
          {title && <Card.Title>{title}</Card.Title>}
          {description && <Card.Description>{description}</Card.Description>}
        </Card.Header>
      )}
      {children && <Card.Content className="text-sm">{children}</Card.Content>}
      {actions && (
        <Card.Footer className="gap-2">
          {Array.isArray(actions)
            ? actions.map((a) => (
                <Button key={a.label} size="sm" variant={a.primary ? "primary" : "tertiary"} onPress={a.onPress}>
                  {a.label}
                </Button>
              ))
            : actions}
        </Card.Footer>
      )}
    </Card>
  );
}
