import './Function.extend.js';

var Bundle=Function.extend(Function, function () {
	var _=this(Bundle);
	Bundle=_[Bundle];

	function Bundle() {
		_['base'].apply(this, arguments);
	}

	Bundle.SourceUrl=function (path) {
		return `https://esm.sh/gh/kenkin360/FlowAssistant/${path}?raw`;
	};

	Bundle.Config=[
		['Workspace', Bundle.SourceUrl('views/Workspace.js')]
		, ['ViewBase', Bundle.SourceUrl('views/ViewBase.js')]
		, ['DisplayText', Bundle.SourceUrl('DisplayText.js')]
		, ['Conversation', Bundle.SourceUrl('Conversation.js')]
		, ['HtmlNode', 'https://esm.sh/gh/kenkin360/FlowerX/HtmlNode.js?raw']
		, ['Modal', 'https://esm.sh/gh/kenkin360/FlowerX/Modal.js?raw']
		, ['ImageService', Bundle.SourceUrl('ImageService.js')]
		, ['VideoService', Bundle.SourceUrl('VideoService.js')]
		, ['Message', Bundle.SourceUrl('models/Message.js')]
		, ['Media', Bundle.SourceUrl('models/Media.js')]
		, ['Modules', Bundle.SourceUrl('Modules.js')]
		, ['ImageGenerationRequest', Bundle.SourceUrl('models/ImageGenerationRequest.js')]
		, ['Assistant2', Bundle.SourceUrl('Assistant2.js')]
		, ['CognitiveMemo', Bundle.SourceUrl('CognitiveMemo.js')]
		, ['Assistant', Bundle.SourceUrl('Assistant.js')]
		, ['Participant', Bundle.SourceUrl('Participant.js')]
		, ['Dimensions', Bundle.SourceUrl('models/Dimensions.js')]
		, ['cv', 'https://esm.sh/gh/TechStark/opencv-js/dist/opencv.js?raw', 'Mat']
		, ['SourceHelper', Bundle.SourceUrl('SourceHelper.js')]
		, ['ThrowHelper', Bundle.SourceUrl('ThrowHelper.js')]
		, ['Diagnostics', Bundle.SourceUrl('views/Diagnostics.js')]
	];
});

export { Bundle };
